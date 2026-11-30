/**
 * Generate alfons.manifest.json from the source tree.
 *
 * The manifest is what the MCP server answers from. Serving it from a generated
 * file rather than parsing .svelte on every call keeps a tool call a lookup, and
 * keeps the source tree the single authority — regenerating against an unchanged
 * tree must produce a byte-identical file, so drift is a diff (AL-003 C7).
 *
 * Props are read from the components themselves, never from dist/. The
 * declarations there are hand-typed literals in vite.config.ts covering 13 of 83
 * components (AL-011), so reading them would make the manifest a copy of a copy.
 *
 * Two entry points, because the manifest has two kinds of fact in it (D-162):
 *
 *   bun run manifest        parse the tree, join authored lifecycle from the
 *                           context database, write the file. Needs Postgres.
 *   bun run manifest:check  parse the tree and compare only the derived fields
 *                           against the committed file. Needs nothing, which is
 *                           what CI runs — a runner has no database, and a
 *                           gate that silently emitted an unannotated manifest
 *                           would report drift on every build.
 */
import {
	existsSync,
	readFileSync,
	readdirSync,
	renameSync,
	statSync,
	unlinkSync,
	writeFileSync
} from 'node:fs';
import { join, relative, basename, dirname } from 'node:path';
import postcss from 'postcss';
import ts from 'typescript';
import { rows } from './psql.ts';
import { sourceDigest } from '../src/manifest/source-digest.ts';
import type {
	Manifest,
	ComponentEntry,
	TokenEntry,
	PropEntry,
	PropsSource,
	Surface,
	TokenLayer,
	Lifecycle,
	LayoutTier,
	Tombstone,
	DesignDecisionEntry
} from '../src/manifest/types.ts';

const ROOT = join(import.meta.dirname, '..');
const COMPONENTS_DIR = join(ROOT, 'src/components');
const TOKENS_DIR = join(ROOT, 'src/tokens');
const STORIES_DIR = join(ROOT, 'src/stories');
const OUT = join(ROOT, 'alfons.manifest.json');

const SCHEMA_VERSION = 5;

/** Aggregates rather than defines, so its @import lines are not definitions. */
const TOKEN_ENTRY_MANIFEST = 'public.css';

function walk(dir: string, predicate: (path: string) => boolean): string[] {
	const found: string[] = [];
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		if (statSync(full).isDirectory()) found.push(...walk(full, predicate));
		else if (predicate(full)) found.push(full);
	}
	return found.sort();
}

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

/**
 * Surface cannot be read from the selector: admin.css and the public token
 * files all define into `:root` under `@layer base`, so the rule itself says
 * nothing. Two weaker signals stand in, and it takes both.
 *
 * The defining file was the original rule, and it is still right for the 17
 * tokens in admin.css that carry no prefix — --chart-bg-admin, the
 * --stat-icon-bg-* set. But nine --admin-* tokens have since been consolidated
 * into colours.css and elevation.css, and file alone marked every one of them
 * legal on a public surface. The name prefix was never sufficient either, for
 * the same 17. Their union is, and each covers the other's gap.
 *
 * Caught by AL-004 C4 rather than by anything in AL-003, which is the argument
 * for the MCP existing at all: the manifest looked correct until something
 * asked it a question that depended on this field being right.
 *
 * Since AL-027 neither signal matches a definition, so every token is public:
 * the --admin-* names are retired, and themes/admin.css is an overlay, whose
 * declarations collectTokens never records as definitions. The admin surface
 * is kept for the MCP and the rules that still take one.
 */
function surfaceFor(file: string, name: string): Surface {
	return basename(file) === 'admin.css' || name.startsWith('--admin-') ? 'admin' : 'public';
}

/** Every file in a theme directory sets semantic tokens only (D-238 rule 1). */
const THEMES_DIR = 'themes';

/**
 * The layer of each token file outside themes/, written out rather than
 * inferred. A new token file must be added here, and until it is the manifest
 * refuses to build: a file defaulting silently to either layer would put its
 * tokens on the wrong side of the boundary rule that reads this field.
 *
 * spacing.css and typography.css are semantic although they hold raw lengths:
 * components index those scales directly (`var(--space-${n})` from resolveGap
 * is a typed public API), so they are what components read, not what tokens
 * are built from. They are shared by every theme rather than part of one: a
 * theme may set them, and a complete theme is not required to.
 */
const TOKEN_FILE_LAYERS: Record<string, TokenLayer> = {
	'primitives.css': 'primitive',
	'spacing.css': 'semantic',
	'typography.css': 'semantic'
};

function layerFor(tokenFile: string): TokenLayer {
	if (tokenFile.startsWith(`${THEMES_DIR}/`)) return 'semantic';
	const layer = TOKEN_FILE_LAYERS[tokenFile];
	if (!layer) {
		throw new Error(
			`src/tokens/${tokenFile} defines tokens but has no layer. Add it to ` +
				'TOKEN_FILE_LAYERS in scripts/generate-manifest.ts, or move it under themes/.'
		);
	}
	return layer;
}

// ---------------------------------------------------------------------------
// Themes (D-238)
// ---------------------------------------------------------------------------

type ThemeKind = 'complete' | 'overlay';

/**
 * A theme file says which kind it is in its header, as `@theme complete` or
 * `@theme overlay`. Written out rather than inferred from the selector or the
 * token count, because the kind decides which rule the file is held to, and an
 * incomplete theme that was inferred to be an overlay would pass both.
 */
const THEME_KIND_MARKER = /@theme\s+(complete|overlay)\b/;

interface ThemeFile {
	file: string;
	kind: ThemeKind;
	sets: Set<string>;
}

function readThemeFile(path: string, tokenFile: string): ThemeFile {
	const root = postcss.parse(readFileSync(path, 'utf8'), { from: path });
	let kind: ThemeKind | null = null;
	const sets = new Set<string>();
	root.walk((node) => {
		if (node.type === 'comment') {
			const marker = node.text.match(THEME_KIND_MARKER);
			if (marker) kind = marker[1] as ThemeKind;
		} else if (node.type === 'decl' && node.prop.startsWith('--')) {
			sets.add(node.prop);
		}
	});
	if (!kind) {
		throw new Error(
			`src/tokens/${tokenFile} is a theme but does not say which kind. Put ` +
				'`@theme complete` or `@theme overlay` in its header comment.'
		);
	}
	return { file: tokenFile, kind, sets };
}

/** Every theme file under `tokensDir`, sorted by path. */
function readThemes(tokensDir: string): ThemeFile[] {
	return walk(tokensDir, (path) => path.endsWith('.css'))
		.map((path) => ({ path, tokenFile: relative(tokensDir, path) }))
		.filter(({ tokenFile }) => tokenFile.startsWith(`${THEMES_DIR}/`))
		.map(({ path, tokenFile }) => readThemeFile(path, tokenFile));
}

/**
 * The two D-238 rules a theme is held to, as messages; empty when both hold.
 *
 * A complete theme sets every token that any complete theme sets. The required
 * set is the complete themes' own union rather than "every semantic token",
 * because spacing.css and typography.css are semantic and shared: a theme may
 * restate a spacing step, but no theme has to. Taking the union also means a
 * token added to one complete theme is immediately missing from the others,
 * which is the point — a second theme that silently fell back to Meccano for
 * a new role would look finished and be wrong.
 *
 * An overlay sets only semantic tokens that already exist, in a complete theme
 * or a shared semantic file. Setting a primitive would repaint the palette
 * under every theme beneath it; setting a name nothing defines would be a role
 * no complete theme gives a value outside the overlay.
 *
 * A complete theme may not set a primitive either. It may define tokens of its
 * own, since that is where every new role is born.
 *
 * Exported so scripts/test-theme-completeness.ts can hold it to fixture trees.
 */
export function themeViolations(tokensDir: string): string[] {
	const themes = readThemes(tokensDir);
	const layerOf = new Map<string, TokenLayer>();
	for (const path of walk(tokensDir, (path) => path.endsWith('.css'))) {
		const tokenFile = relative(tokensDir, path);
		if (basename(path) === TOKEN_ENTRY_MANIFEST || tokenFile.startsWith(`${THEMES_DIR}/`)) continue;
		postcss.parse(readFileSync(path, 'utf8'), { from: path }).walkDecls((decl) => {
			// Asked per declaration, as collectTokens does: base.css defines no
			// token, so it needs no layer.
			if (decl.prop.startsWith('--')) layerOf.set(decl.prop, layerFor(tokenFile));
		});
	}

	const complete = themes.filter((theme) => theme.kind === 'complete');
	const required = new Set(complete.flatMap((theme) => [...theme.sets]));
	const violations: string[] = [];

	for (const theme of themes) {
		const primitives = [...theme.sets].filter((name) => layerOf.get(name) === 'primitive');
		if (primitives.length) {
			violations.push(
				`${theme.file} (${theme.kind}) sets primitive tokens, which no theme may: ` +
					primitives.sort().join(', ')
			);
		}
		if (theme.kind === 'complete') {
			const unset = [...required].filter((name) => !theme.sets.has(name));
			if (unset.length) {
				violations.push(
					`${theme.file} is a complete theme but leaves ${unset.length} semantic ` +
						`token(s) unset: ${unset.sort().join(', ')}`
				);
			}
		} else {
			const unknown = [...theme.sets].filter((name) => !required.has(name) && !layerOf.has(name));
			if (unknown.length) {
				violations.push(
					`${theme.file} is an overlay but sets tokens no complete theme or shared file ` +
						`defines: ${unknown.sort().join(', ')}`
				);
			}
		}
	}
	if (!complete.length) violations.push(`no complete theme under ${THEMES_DIR}/`);
	return violations;
}

function overlayThemeFiles(): Set<string> {
	return new Set(
		readThemes(TOKENS_DIR)
			.filter((theme) => theme.kind === 'overlay')
			.map((theme) => theme.file)
	);
}

/**
 * `/* @category colours *\/` sets the category of the declarations after it, up
 * to the next marker in the same file. Only files that hold several subjects
 * need one: primitives.css and a theme carry colour, elevation and motion
 * tokens side by side, and their filename says which layer they are, not what
 * subject. Without the marker every token in them would be filed under
 * "primitives" or "meccano", and get_tokens(category: 'colours') would come
 * back empty.
 */
const CATEGORY_MARKER = /^@category\s+([a-z-]+)$/;

/**
 * Parse the token layer with a real CSS parser rather than by line.
 *
 * Line-based scanning silently dropped seven tokens whose values span multiple
 * lines — --elevation-1 through -3, --ease-spring and --ease-spring-wobbly,
 * whose linear() easing curve runs to twenty lines. They were not reported as
 * failures; they were simply absent, which is the worst way for a manifest to
 * be wrong. postcss joins a declaration's value regardless of how it is wrapped.
 */
function collectTokens(): { tokens: TokenEntry[]; usedInTokenLayer: Set<string> } {
	const files = walk(TOKENS_DIR, (path) => path.endsWith('.css'));
	const tokens = new Map<string, TokenEntry>();
	const usedInTokenLayer = new Set<string>();
	// An overlay restates tokens a complete theme defines. Its values are an
	// override in a narrower scope, so they are consumers here and never the
	// definition: themes/admin.css sorts before themes/meccano.css, and would
	// otherwise win "first definition wins" for every token it sets.
	const overlays = overlayThemeFiles();

	for (const file of files) {
		const filename = basename(file);
		if (filename === TOKEN_ENTRY_MANIFEST) continue;

		const root = postcss.parse(readFileSync(file, 'utf8'), { from: file });
		const tokenFile = relative(TOKENS_DIR, file);
		const isOverlay = overlays.has(tokenFile);
		let category = filename.replace(/\.css$/, '');

		root.walk((node) => {
			if (node.type === 'comment') {
				const marker = node.text.trim().match(CATEGORY_MARKER);
				if (marker) category = marker[1];
				return;
			}
			if (node.type !== 'decl') return;
			const decl = node;

			// Every var() in the token layer is a consumer. A token used only by
			// another token is used — treating it as orphaned reported --frost-1
			// and the whole elevation ladder as dead.
			for (const match of decl.value.matchAll(/var\((--[a-z0-9-]+)/g)) {
				usedInTokenLayer.add(match[1]);
			}

			if (!decl.prop.startsWith('--') || isOverlay) return;
			// First definition wins; later ones are overrides in narrower scopes.
			if (tokens.has(decl.prop)) return;
			tokens.set(decl.prop, {
				name: decl.prop,
				// Collapse whitespace: a multi-line value carries its source
				// indentation, so a purely cosmetic reformat of the token files
				// would otherwise churn the manifest and trip the drift gate for
				// no semantic change.
				value: decl.value.replace(/\s+/g, ' ').trim(),
				file: tokenFile,
				category,
				surface: surfaceFor(file, decl.prop),
				layer: layerFor(tokenFile),
				referencedBy: [],
				usedInTokenLayer: false,
				usedInStories: false,
				lifecycle: null
			});
		});
	}
	return { tokens: [...tokens.values()], usedInTokenLayer };
}

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------

/** Pull the contents of a <script> block, optionally the `module` one. */
function scriptBlock(source: string, module: boolean): string | null {
	const pattern = module
		? /<script[^>]*\bmodule\b[^>]*>([\s\S]*?)<\/script>/
		: /<script(?![^>]*\bmodule\b)[^>]*>([\s\S]*?)<\/script>/;
	return source.match(pattern)?.[1] ?? null;
}

/**
 * Read props from an exported `*Props` interface using the TypeScript parser.
 *
 * Deliberately not a regular expression. A union type containing a semicolon or
 * a nested object literal defeats line-splitting, and the AL-001 verification
 * established what happens when structure is guessed from text.
 */
function propsFromInterface(moduleScript: string): PropEntry[] | null {
	const file = ts.createSourceFile('m.ts', moduleScript, ts.ScriptTarget.Latest, true);
	let props: PropEntry[] | null = null;

	file.forEachChild((node) => {
		if (!ts.isInterfaceDeclaration(node) || !node.name.text.endsWith('Props')) return;
		props = node.members.filter(ts.isPropertySignature).map((member) => ({
			name: member.name.getText(file),
			type: member.type?.getText(file),
			optional: Boolean(member.questionToken)
		}));
	});
	return props;
}

/**
 * Fall back to the `$props()` destructuring when no interface is declared.
 *
 * Ten components take this path. It recovers names and defaults but no types,
 * which is why propsSource is recorded — an absent type here means "not stated
 * in a form this can read", not "untyped".
 */
function propsFromDestructuring(instanceScript: string): PropEntry[] | null {
	const file = ts.createSourceFile('i.ts', instanceScript, ts.ScriptTarget.Latest, true);
	let props: PropEntry[] | null = null;

	const visit = (node: ts.Node): void => {
		if (
			ts.isVariableDeclaration(node) &&
			ts.isObjectBindingPattern(node.name) &&
			node.initializer &&
			ts.isCallExpression(node.initializer) &&
			node.initializer.expression.getText(file) === '$props'
		) {
			props = node.name.elements
				.filter((element) => !element.dotDotDotToken)
				.map((element) => ({
					name: (element.propertyName ?? element.name).getText(file),
					optional: Boolean(element.initializer),
					defaultValue: element.initializer?.getText(file)
				}));
		}
		ts.forEachChild(node, visit);
	};
	visit(file);
	return props;
}

/**
 * Read the leading doc comment, which every component writes to one shape:
 *
 *     Name — one-sentence summary.
 *
 *     Usage:
 *       <Markup />
 *
 *     Features:
 *     - behaviour the prop types cannot state
 *
 * Extracted rather than left in the file because get_component answers with it.
 * That promotes the block from a comment to an interface: an agent building
 * against Alfons sees this text and nothing else about how to compose the
 * component, so a stale Usage block is now a wrong answer rather than an
 * out-of-date note.
 */
function docsFromComment(instanceScript: string): {
	summary: string | null;
	usage: string | null;
	features: string[];
} {
	const block = instanceScript.match(/\/\*\*([\s\S]*?)\*\//)?.[1];
	if (!block) return { summary: null, usage: null, features: [] };

	// Strip the leading ` * ` gutter without touching indentation inside the
	// Usage block, which is markup and where nesting carries meaning.
	const lines = block.split('\n').map((line) => line.replace(/^\s*\* ?/, ''));

	// Most components write the shape above, and some do not. StatCard has no em
	// dash and puts `Usage:` and `Features:` inline with their content, all on
	// consecutive lines. Assuming the common shape gave it the summary
	// "StatCard Usage: `<StatCard label=..." — the whole comment, presented to
	// an agent as a one-line description. Both forms are read here rather than
	// the outliers being reformatted, because the manifest reads whatever is in
	// the tree and a rule that only works on tidy input is not a rule.
	// `[^:]*` after the label, because PageFrame writes `Usage (public):` and
	// `Usage (admin with sidebar):` to document two arrangements. An exact
	// `Usage:` match silently gave the one component with two usage examples no
	// usage at all — the failure mode of a strict parser over prose, which is
	// always to return nothing rather than to complain.
	const heading = /^(Usage|Features|Example|Notes?|Props)\b[^:]*:/i;
	const labelled = (label: string) => new RegExp(`^${label}\\b[^:]*:\\s*(.*)$`, 'i');

	const indexOfHeading = (label: string) =>
		lines.findIndex((line) => labelled(label).test(line.trim()));

	// The title runs from the first non-empty line to the first blank line OR
	// the first section heading, whichever comes first.
	const titleStart = lines.findIndex((line) => line.trim().length > 0);
	const titleEnd =
		titleStart === -1
			? -1
			: lines.findIndex(
					(line, index) =>
						index > titleStart && (line.trim().length === 0 || heading.test(line.trim()))
				);

	const title =
		titleStart === -1
			? ''
			: lines
					.slice(titleStart, titleEnd === -1 ? titleStart + 1 : titleEnd)
					.map((line) => line.trim())
					.join(' ')
					.trim();

	const summary = title.split('—')[1]?.trim() || title || null;

	const usageStart = indexOfHeading('Usage');
	const featuresStart = indexOfHeading('Features');

	// `Usage: <code>` on one line, or `Usage:` followed by an indented block.
	// The inline remainder is checked first: when it is non-empty that IS the
	// usage, and the lines below belong to whatever comes next.
	const usageInline =
		usageStart === -1 ? '' : (lines[usageStart].trim().match(labelled('Usage'))?.[1] ?? '').trim();

	const usage =
		usageStart === -1
			? null
			: usageInline ||
				lines
					.slice(usageStart + 1, featuresStart === -1 ? undefined : featuresStart)
					.join('\n')
					.replace(/^\n+|\s+$/g, '') ||
				null;

	const featuresInline =
		featuresStart === -1
			? ''
			: (lines[featuresStart].trim().match(labelled('Features'))?.[1] ?? '').trim();

	const features =
		featuresStart === -1
			? []
			: featuresInline
				? // A prose list rather than bullets. Split on commas, which is what
					// the one component writing it this way actually means.
					featuresInline
						.split(',')
						.map((item) => item.trim())
						.filter(Boolean)
				: lines
						.slice(featuresStart + 1)
						.filter((line) => line.trim().startsWith('- '))
						.map((line) => line.trim().slice(2).trim());

	return { summary, usage, features };
}

/** Storybook derives an id by kebab-casing the title and joining its segments. */
function storyIdFromTitle(title: string): string {
	return title
		.toLowerCase()
		.replace(/[/\s]+/g, '-')
		.replace(/[^a-z0-9-]/g, '');
}

function collectStoryIds(): Map<string, string> {
	const byComponent = new Map<string, string>();
	const files = walk(STORIES_DIR, (path) => /\.stories\.(svelte|ts|js)$/.test(path));

	for (const file of files) {
		const source = readFileSync(file, 'utf8');
		const title = source.match(/title:\s*['"]([^'"]+)['"]/)?.[1];
		if (!title) continue;

		// Prefer the declared subject over the first import. Radio.stories
		// imports both Radio and RadioGroup but declares `component: RadioGroup`,
		// so first-import-wins only agreed with it by accident of ordering.
		const declared = source.match(/component:\s*(\w+)/)?.[1];
		const imported = source.match(
			/import\s+(\w+)\s+from\s+['"][^'"]*\/components\/[^'"]+\.svelte['"]/
		)?.[1];

		const subject = declared ?? imported;
		if (!subject) continue;
		if (!byComponent.has(subject)) byComponent.set(subject, storyIdFromTitle(title));
	}
	return byComponent;
}

function collectComponents(): { components: ComponentEntry[]; unparsed: string[] } {
	const files = walk(COMPONENTS_DIR, (path) => path.endsWith('.svelte'));
	const storyIds = collectStoryIds();

	// Keyed by directory, not concatenated. A single blob and a \bName\b test
	// reported src/components/admin/Modal.svelte as exported because the
	// unrelated modals barrel mentions Modal — and that file is in fact
	// unreachable, which is the one thing `exported` exists to reveal. Match
	// the re-export against the barrel sitting beside the component instead.
	const barrels = new Map(
		walk(COMPONENTS_DIR, (path) => path.endsWith('index.ts')).map((path) => [
			dirname(path),
			readFileSync(path, 'utf8')
		])
	);

	const components: ComponentEntry[] = [];
	const unparsed: string[] = [];

	for (const file of files) {
		const source = readFileSync(file, 'utf8');
		const name = basename(file, '.svelte');
		const moduleScript = scriptBlock(source, true);
		const instanceScript = scriptBlock(source, false);

		// A component with no script block at all is not "props: []" — it is
		// unread, and saying so is the point of C5.
		if (!moduleScript && !instanceScript) {
			unparsed.push(relative(ROOT, file));
			continue;
		}

		let props: PropEntry[] | null = null;
		let propsSource: PropsSource = 'none';

		if (moduleScript) props = propsFromInterface(moduleScript);
		if (props) propsSource = 'interface';
		else if (instanceScript) {
			props = propsFromDestructuring(instanceScript);
			if (props) propsSource = 'destructuring';
		}

		const tokensUsed = [
			...new Set([...source.matchAll(/var\((--[a-z0-9-]+)/g)].map((match) => match[1]))
		].sort();

		const composes = [
			...new Set(
				[...source.matchAll(/import\s+(\w+)\s+from\s+['"][^'"]*\.svelte['"]/g)].map(
					(match) => match[1]
				)
			)
		].sort();

		components.push({
			name,
			category: relative(COMPONENTS_DIR, dirname(file)),
			path: relative(ROOT, file),
			propsSource,
			props: (props ?? []).sort((a, b) => a.name.localeCompare(b.name)),
			tokensUsed,
			composes,
			importedBy: [],
			exported: (barrels.get(dirname(file)) ?? '').includes(`./${name}.svelte`),
			...docsFromComment(instanceScript ?? moduleScript ?? ''),
			storyId: storyIds.get(name) ?? null,
			lifecycle: null,
			layoutTier: null
		});
	}
	return { components, unparsed };
}

// ---------------------------------------------------------------------------
// Reverse indexes — who consumes what
// ---------------------------------------------------------------------------

/**
 * Built from the same parse rather than a second pass, so the forward and
 * reverse views cannot disagree. An entry with no consumer is the signal the
 * orphan rules read: 111 tokens had none at the time this was written.
 */
/**
 * Two components may not share a name.
 *
 * The reverse indexes below are keyed by bare name, because that is all an
 * `import Modal from './Modal.svelte'` gives you. With two files called
 * Modal.svelte, one silently wins the key and the other's importers are
 * credited to it — which is exactly what happened: the manifest reported
 * src/components/admin/Modal.svelte as imported by nothing while two admin
 * components were importing it, and it was deleted on the strength of that.
 * The build caught it; the manifest should have.
 *
 * A hard failure rather than a warning, because every wrong answer downstream
 * looks perfectly well-formed.
 */
function refuseDuplicateNames(components: ComponentEntry[]): void {
	const byName = new Map<string, string[]>();
	for (const component of components) {
		byName.set(component.name, [...(byName.get(component.name) ?? []), component.path]);
	}

	const duplicates = [...byName].filter(([, paths]) => paths.length > 1);
	if (!duplicates.length) return;

	console.error('\nComponent names must be unique — the reverse indexes are keyed by name:');
	for (const [name, paths] of duplicates) console.error(`  ${name}: ${paths.join(', ')}`);
	process.exit(1);
}

function linkConsumers(components: ComponentEntry[], tokens: TokenEntry[]): void {
	const tokenIndex = new Map(tokens.map((token) => [token.name, token]));
	const componentIndex = new Map(components.map((component) => [component.name, component]));

	for (const component of components) {
		for (const token of component.tokensUsed) {
			tokenIndex.get(token)?.referencedBy.push(component.name);
		}
		for (const child of component.composes) {
			componentIndex.get(child)?.importedBy.push(component.name);
		}
	}

	for (const token of tokens) token.referencedBy.sort();
	for (const component of components) component.importedBy.sort();
}

// ---------------------------------------------------------------------------
// Tailwind collisions
// ---------------------------------------------------------------------------

/**
 * Alfons token names that Tailwind v4 also defines in its default `@theme`.
 *
 * Read from the installed tailwindcss rather than written down, because a
 * hand-kept list would silently rot on the next Tailwind upgrade — and rotting
 * silently is precisely the failure being guarded against. If the file is not
 * where it is expected, that is reported and treated as no collisions rather
 * than failing the build: a wrong empty list is no worse than the status quo
 * ante, whereas an unbuildable library is.
 */
function tailwindShadowedTokens(tokenNames: Set<string>): string[] {
	const themePath = join(ROOT, 'node_modules/tailwindcss/theme.css');
	if (!existsSync(themePath)) {
		console.warn(`warning: no ${relative(ROOT, themePath)}; skipping the shadow check.`);
		return [];
	}

	const shadowed: string[] = [];
	postcss.parse(readFileSync(themePath, 'utf8'), { from: themePath }).walkDecls((decl) => {
		if (decl.prop.startsWith('--') && tokenNames.has(decl.prop)) shadowed.push(decl.prop);
	});
	return [...new Set(shadowed)].sort();
}

// ---------------------------------------------------------------------------
// Derived facts — everything above, assembled
// ---------------------------------------------------------------------------

/** Sorted throughout and carrying no timestamp, so an unchanged tree yields an
 *  identical file and CI can fail on the diff (C7). */
function buildDerived(): Manifest {
	const { tokens, usedInTokenLayer } = collectTokens();
	const { components, unparsed } = collectComponents();
	refuseDuplicateNames(components);
	linkConsumers(components, tokens);

	const usedInStories = new Set(
		walk(STORIES_DIR, (path) => /\.stories\.(svelte|ts|js)$/.test(path))
			.flatMap((path) => [...readFileSync(path, 'utf8').matchAll(/var\((--[a-z0-9-]+)/g)])
			.map((match) => match[1])
	);

	for (const token of tokens) {
		token.usedInTokenLayer = usedInTokenLayer.has(token.name);
		token.usedInStories = usedInStories.has(token.name);
	}

	return {
		schemaVersion: SCHEMA_VERSION,
		components: components.sort((a, b) => a.name.localeCompare(b.name)),
		tokens: tokens.sort((a, b) => a.name.localeCompare(b.name)),
		designDecisions: [],
		tombstones: [],
		tailwindShadowed: tailwindShadowedTokens(new Set(tokens.map((token) => token.name))),
		unparsed: unparsed.sort(),
		sourceDigest: sourceDigest(ROOT) ?? ''
	};
}

// ---------------------------------------------------------------------------
// Authored facts — the alfons schema in the context database (D-162)
// ---------------------------------------------------------------------------

/**
 * Read every lifecycle row, keyed `kind:name`.
 *
 * Postgres is a BUILD-time dependency and never a runtime one. Nothing that
 * consumes the manifest — the MCP server, Atlas, Field Notes — opens a
 * connection; they read the emitted file, which is the same reason the gateway
 * exists. That is also why this throws rather than degrading: a manifest
 * missing its lifecycle annotations is indistinguishable from one where nothing
 * has been retired, and would quietly tell an agent that --radius-md is simply
 * unknown rather than replaced by --radius under D-160.
 */
function readLifecycle(): Map<string, Lifecycle> {
	// recorded_on is a date, and ::text keeps it one — casting through a
	// timestamp would let a timezone shift churn the manifest by a day.
	const records = rows<{ kind: string; name: string } & Lifecycle>(`
		select coalesce(json_agg(row order by row.kind, row.name), '[]')
		from (
			select kind::text,
			       name,
			       status::text,
			       replacement_name as replacement,
			       reason,
			       decision_id as "decisionId",
			       recorded_on::text as "recordedOn"
			from alfons.lifecycle
		) as row
	`);

	return new Map(
		records.map(({ kind, name, ...lifecycle }) => [`${kind}:${name}`, lifecycle as Lifecycle])
	);
}

/**
 * Read the authored layout composition order (D-168).
 *
 * Separate from lifecycle because it answers a different question, and a
 * component can perfectly well be live and untiered — everything that is not a
 * layout is.
 */
function readLayoutTiers(): Map<string, string> {
	const records = rows<{ name: string; tier: string }>(`
		select coalesce(json_agg(row order by row.name), '[]')
		from (select name, tier::text from alfons.layout_tiers) as row
	`);
	return new Map(records.map((record) => [record.name, record.tier]));
}

/**
 * Read the current text of every decision explicitly admitted to Alfons.
 *
 * The membership row is the authored fact. The prose stays in the ledger, so
 * an amendment is visible on the next build without copying it into a second
 * table. Superseded decisions remain searchable because they explain existing
 * artefacts; callers can see the flag and avoid treating them as current.
 */
function readDesignDecisions(): DesignDecisionEntry[] {
	return rows<DesignDecisionEntry>(`
		select coalesce(json_agg(row order by row."decidedOn" desc, row.id desc), '[]')
		from (
			select decision.id,
			       decision.decided_on::text as "decidedOn",
			       decision.level::text,
			       decision.question,
			       decision.resolution,
			       decision.rationale,
			       decision.is_superseded as superseded
			from alfons.design_decisions as membership
			join ledger_api.decisions_v1 as decision
			  on decision.id = membership.decision_id
		) as row
	`);
}

/**
 * Attach each judgement to its subject, and tombstone the ones with none.
 *
 * A lifecycle row with no derived counterpart is not an error: it is the normal
 * end state of a retirement that finished cleaning up. Emitting it keeps the
 * answer available after the definition is gone.
 */
function applyLifecycle(
	manifest: Manifest,
	lifecycle: Map<string, Lifecycle>,
	layoutTiers: Map<string, string>,
	designDecisions: DesignDecisionEntry[]
): void {
	const claimed = new Set<string>();
	manifest.designDecisions = designDecisions;

	for (const component of manifest.components) {
		component.layoutTier = (layoutTiers.get(component.name) as LayoutTier) ?? null;
	}

	// A layout with no tier is a gap in the authored record, not a component
	// that sits nowhere — and an untiered layout is invisible to the nesting
	// rule, which fails open and silently. Worth a warning at build time.
	const untiered = manifest.components.filter(
		(component) => component.category === 'layouts' && !component.layoutTier
	);
	if (untiered.length) {
		console.warn(
			`warning: ${untiered.length} layout component(s) have no tier in alfons.layout_tiers ` +
				`and will not be checked by the nesting rule: ` +
				`${untiered.map((component) => component.name).join(', ')}`
		);
	}

	for (const token of manifest.tokens) {
		const key = `token:${token.name}`;
		token.lifecycle = lifecycle.get(key) ?? null;
		if (token.lifecycle) claimed.add(key);
	}
	for (const component of manifest.components) {
		const key = `component:${component.name}`;
		component.lifecycle = lifecycle.get(key) ?? null;
		if (component.lifecycle) claimed.add(key);
	}

	manifest.tombstones = [...lifecycle]
		.filter(([key]) => !claimed.has(key))
		.map(([key, entry]) => {
			const [kind, ...rest] = key.split(':');
			return { kind: kind as Tombstone['kind'], name: rest.join(':'), lifecycle: entry };
		})
		.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------

/**
 * Strip the authored half back out.
 *
 * `manifest:check` compares this projection of the committed file against a
 * fresh parse of the tree, which is what lets CI gate drift on a runner with no
 * database. It catches a component or token added without regenerating; it
 * cannot catch a lifecycle row edited in Postgres without regenerating, which
 * is caught instead by the full run that wrote the row.
 */
function derivedOnly(manifest: Manifest): Manifest {
	return {
		schemaVersion: manifest.schemaVersion,
		components: manifest.components.map((entry) => ({
			...entry,
			lifecycle: null,
			layoutTier: null
		})),
		tokens: manifest.tokens.map((entry) => ({ ...entry, lifecycle: null })),
		designDecisions: [],
		tombstones: [],
		tailwindShadowed: manifest.tailwindShadowed,
		unparsed: manifest.unparsed,
		sourceDigest: manifest.sourceDigest
	};
}

function reportUnparsed(manifest: Manifest): void {
	if (!manifest.unparsed.length) return;
	console.error(`\n${manifest.unparsed.length} component(s) could not be parsed:`);
	for (const path of manifest.unparsed) console.error(`  ${path}`);
	process.exit(1);
}

/** Refuse a theme that breaks D-238 before anything else, in both modes, so CI
 *  (which runs only --check) holds every theme to it. */
function refuseBrokenThemes(): void {
	const violations = themeViolations(TOKENS_DIR);
	if (!violations.length) return;
	console.error(`\n${violations.length} theme rule(s) broken (D-238):`);
	for (const violation of violations) console.error(`  ${violation}`);
	process.exit(1);
}

function main(): void {
	refuseBrokenThemes();
	const derived = buildDerived();

	if (process.argv.includes('--check')) {
		const committed = JSON.parse(readFileSync(OUT, 'utf8')) as Manifest;
		const expected = JSON.stringify(derivedOnly(derived), null, 2);
		const actual = JSON.stringify(derivedOnly(committed), null, 2);

		if (expected !== actual) {
			console.error(
				'alfons.manifest.json is stale: its derived facts do not match the source tree.\n' +
					'Run `bun run manifest` (which needs the context database) and commit the result.'
			);
			process.exit(1);
		}
		console.log(
			`manifest: derived facts current — ${derived.components.length} components, ` +
				`${derived.tokens.length} tokens`
		);
		reportUnparsed(derived);
	} else {
		applyLifecycle(derived, readLifecycle(), readLayoutTiers(), readDesignDecisions());
		const temporary = `${OUT}.${process.pid}.tmp`;
		try {
			writeFileSync(temporary, `${JSON.stringify(derived, null, 2)}\n`);
			// rename(2) replaces the previous file atomically on the supported local
			// filesystems, so a hot-reloading MCP sees either complete schema version.
			renameSync(temporary, OUT);
		} finally {
			if (existsSync(temporary)) unlinkSync(temporary);
		}

		const unannotatedOrphans = derived.tokens.filter(
			(token) =>
				token.referencedBy.length === 0 &&
				!token.usedInTokenLayer &&
				!token.usedInStories &&
				!token.lifecycle
		).length;
		const noProps = derived.components.filter((entry) => entry.propsSource === 'none').length;

		console.log(
			`manifest: ${derived.components.length} components, ${derived.tokens.length} tokens ` +
				`(${unannotatedOrphans} with no consumer and no lifecycle row), ` +
				`${derived.tombstones.length} tombstones, ${noProps} with no readable props`
		);
		reportUnparsed(derived);
	}
}

// The theme test imports themeViolations, and importing must not write the
// manifest.
if (import.meta.main) main();
