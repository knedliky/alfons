/**
 * Exercise every Alfons MCP tool and assert the answers are usable.
 *
 * Two layers, because they fail differently. The tool functions are checked
 * directly against the manifest — that catches a wrong answer. The server is
 * then spawned over real stdio and asked to list its tools — that catches a
 * server which cannot start, which no amount of testing the pure functions
 * would reveal.
 *
 * Asserting on content rather than on shape is the point. A test that only
 * checks find_components returned an array passes just as happily when it
 * returns the wrong components, and that is the failure mode that matters: an
 * agent acts on the first result.
 *
 * Run: bun run mcp:smoke
 */
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { loadManifest, storybookBase } from '../src/mcp/manifest.ts';
import { planPrototypeRound, promotePrototype } from '../src/mcp/prototypes.ts';
import { review } from '../src/rules/index.ts';
import {
	findComponents,
	findDesignMemory,
	getComponent,
	getLayoutRecipe,
	getTokens,
	listSurfaces
} from '../src/mcp/tools.ts';

let failures = 0;

function check(description: string, condition: boolean, detail?: unknown): void {
	if (condition) {
		console.log(`  ok    ${description}`);
		return;
	}
	failures++;
	console.error(`  FAIL  ${description}`);
	if (detail !== undefined) console.error(`        ${JSON.stringify(detail)}`);
}

const manifest = loadManifest();
console.log(`manifest: ${manifest.components.length} components, ${manifest.tokens.length} tokens`);

// ---------------------------------------------------------------------------
console.log('\nfind_components');
// The query from AL-004 C2, verbatim. StatusBadge is the right answer and the
// assertion says so by name — "returned something" would not have caught the
// ranking bug where prop names outweighed the component name.
const statusMatches = findComponents(manifest, 'something to show a status');
check(
	'ranks StatusBadge first for "something to show a status"',
	statusMatches[0]?.name === 'StatusBadge',
	statusMatches.slice(0, 3)
);
check('returns several candidates, not just one', statusMatches.length > 1, statusMatches.length);
check(
	'every match carries a summary',
	statusMatches.every((match) => match.summary),
	statusMatches.filter((m) => !m.summary)
);

const gridMatches = findComponents(manifest, 'lay out cards in a grid');
check(
	'finds Grid for "lay out cards in a grid"',
	gridMatches.some((match) => match.name === 'Grid'),
	gridMatches.slice(0, 3)
);

check(
	'an empty query returns nothing rather than everything',
	findComponents(manifest, '   ').length === 0
);

// ---------------------------------------------------------------------------
console.log('\nfind_design_memory');
const memory = findDesignMemory(manifest, 'self updating hooks confirmed decisions');
check(
	'finds the decision governing self-updating design memory',
	memory.decisions[0]?.id === 'D-182',
	memory.decisions.slice(0, 3)
);
check(
	'returns the rationale, not only the decision id',
	Boolean(memory.decisions[0]?.rationale),
	memory.decisions[0]
);

// ---------------------------------------------------------------------------
console.log('\nget_component');
const button = getComponent(manifest, 'button', storybookBase()) as Record<string, never>;
check('resolves case-insensitively', button.found === true);
check('returns typed props', Array.isArray(button.props) && (button.props as unknown[]).length > 0);
check(
	'extracts variant values from the union type',
	(button.variants as Record<string, string[]>)?.variant?.includes('ghost'),
	button.variants
);
check(
	'returns a usage example',
	typeof button.usage === 'string' && (button.usage as string).includes('<Button')
);
check(
	'returns a Storybook URL',
	typeof button.storybookUrl === 'string' && (button.storybookUrl as string).includes('/story/')
);
check(
	'returns an import statement',
	button.importStatement === "import { Button } from '@motivka/design';"
);

const card = getComponent(manifest, 'Card', storybookBase()) as Record<string, never>;
check(
	'identifies Snippet props as slots',
	Array.isArray(card.slots) && (card.slots as string[]).includes('children'),
	card.slots
);

const missing = getComponent(manifest, 'Buton', storybookBase()) as Record<string, never>;
check('a typo is not found', missing.found === false);
check(
	'a typo suggests the real name',
	(missing.didYouMean as string[])?.includes('Button'),
	missing.didYouMean
);

// ---------------------------------------------------------------------------
console.log('\nget_tokens');
const publicColours = getTokens(manifest, { category: 'colours', surface: 'public' });
check(
	'narrows to the requested category',
	publicColours.tokens.every((token) => token.category === 'colours')
);
check(
	'excludes admin tokens from a public surface',
	publicColours.tokens.every((token) => token.surface === 'public'),
	publicColours.tokens.filter((t) => t.surface !== 'public').slice(0, 3)
);
check(
	'no --admin-* token reaches a public surface',
	!publicColours.tokens.some((token) => token.name.startsWith('--admin-'))
);

const adminColours = getTokens(manifest, { category: 'colours', surface: 'admin' });
// Every public token, not more of them: since AL-027 admin is an overlay theme
// that restates public roles, so the admin surface has no names of its own.
const adminColourNames = new Set(adminColours.tokens.map((token) => token.name));
check(
	'an admin surface also gets the public tokens',
	publicColours.tokens.every((token) => adminColourNames.has(token.name)),
	{ admin: adminColours.tokens.length, public: publicColours.tokens.length }
);

check(
	'deprecated tokens are hidden by default',
	publicColours.tokens.every((token) => token.status !== 'deprecated')
);

/**
 * These assertions used to name --color-full and expect deprecatedHidden > 0,
 * which passed only while a deprecation backlog happened to exist. D-181
 * emptied it — every deprecated token was either migrated and deleted, or
 * turned out to have a consumer and went back to live — and all three checks
 * failed on a system that was working correctly.
 *
 * So they assert the behaviour instead of a population: the reported count
 * must equal the real one, whatever that is, and the replacement-and-decision
 * contract is checked against a tombstone, which is where it now lives and
 * where 136 rows exercise it.
 */
const deprecatedInManifest = manifest.tokens.filter(
	(token) => token.category === 'colours' && token.lifecycle?.status === 'deprecated'
).length;
check(
	'hidden deprecated tokens are counted, not silently dropped',
	publicColours.deprecatedHidden === deprecatedInManifest,
	{ reported: publicColours.deprecatedHidden, actual: deprecatedInManifest }
);

const tombstone = manifest.tombstones.find(
	(entry) => entry.kind === 'token' && entry.lifecycle.replacement
);
check('a retired token leaves a tombstone', Boolean(tombstone), manifest.tombstones.length);
check(
	'the tombstone carries its replacement',
	Boolean(tombstone?.lifecycle.replacement),
	tombstone
);
check(
	'and the decision that retired it',
	/^D-\d+$/.test(tombstone?.lifecycle.decisionId ?? ''),
	tombstone
);

check(
	'categories are listed for discovery',
	publicColours.categories.includes('spacing'),
	publicColours.categories
);

// ---------------------------------------------------------------------------
console.log('\nget_layout_recipe');
const recipe = getLayoutRecipe(manifest);
check('returns the layout components', recipe.layouts.length > 0);
// Named, not structural. The first version of these assertions checked that
// the ordering was internally consistent — depth non-decreasing, parents before
// children — and passed while the recipe listed PageFrame, the outermost shell,
// last (D-168). Self-consistency is not correctness, and for a derived ordering
// with nothing to derive from it is not even evidence.
check(
	'puts PageFrame in the shell tier',
	recipe.layouts.find((entry) => entry.name === 'PageFrame')?.tier === 'shell',
	recipe.layouts.slice(0, 3)
);
check(
	'puts Stack in the container tier',
	recipe.layouts.find((entry) => entry.name === 'Stack')?.tier === 'container'
);
check(
	'lists every shell before every container',
	(() => {
		const names = recipe.layouts.map((entry) => entry.name);
		const lastShell = Math.max(
			...recipe.layouts
				.filter((entry) => entry.tier === 'shell')
				.map((entry) => names.indexOf(entry.name))
		);
		const firstContainer = Math.min(
			...recipe.layouts
				.filter((entry) => entry.tier === 'container')
				.map((entry) => names.indexOf(entry.name))
		);
		return lastShell < firstContainer;
	})(),
	recipe.layouts.map((entry) => `${entry.name}:${entry.tier}`)
);
check(
	'every layout carries a tier',
	recipe.layouts.every((entry) => entry.tier),
	recipe.layouts.filter((entry) => !entry.tier)
);

// ---------------------------------------------------------------------------
console.log('\nlist_surfaces');
const surfaces = listSurfaces(manifest);
check(
	'lists both surfaces',
	surfaces.surfaces.map((surface) => surface.name).join(',') === 'public,admin'
);
check(
	'admin may use every token public may',
	surfaces.surfaces[1]!.tokenCount >= surfaces.surfaces[0]!.tokenCount
);
check('states that dark is the only colour mode', surfaces.colourMode === 'dark');

// ---------------------------------------------------------------------------
console.log('\nplan_prototype_round');
const plan = planPrototypeRound(manifest, {
	page: 'smoke-page',
	title: 'Smoke page',
	brief: 'A page that exists to be planned by this test.',
	approaches: [1, 2, 3, 4, 5].map((n) => ({
		title: `Direction ${n}`,
		direction: `Explores angle ${n}.`
	}))
});
check(
	'plans round.json plus one page per approach',
	plan.files.length === 6 && plan.files[0]!.path.endsWith('round.json'),
	plan.files.map((file) => file.path)
);
check(
	'every seeded page passes its own review',
	plan.files
		.filter((file) => file.path.endsWith('.svelte'))
		.every((file) => {
			const result = review(file.contents, manifest, 'public');
			return !result.parseError && result.violations.length === 0;
		})
);
check(
	'seeds compose the live shell rather than a template',
	plan.componentsUsed.includes('PageFrame'),
	plan.componentsUsed
);
check(
	'seeds carry the working marker so the glow shows from first render',
	plan.files
		.filter((file) => file.path.endsWith('.svelte'))
		.every((file) => file.contents.includes('data-alfons-working=')),
	null
);
check(
	'the round lives at /dev/<page-name>',
	plan.url === 'https://atlas.localhost/dev/smoke-page',
	plan.url
);
check(
	'four approaches are refused — a round is five',
	(() => {
		try {
			planPrototypeRound(manifest, {
				page: 'smoke-page',
				title: 'Smoke page',
				brief: 'Too few.',
				approaches: [1, 2, 3, 4].map((n) => ({ title: `D${n}`, direction: 'x' }))
			});
			return false;
		} catch {
			return true;
		}
	})()
);

// ---------------------------------------------------------------------------
console.log('\npromote_prototype');
const promotion = promotePrototype(manifest, {
	page: 'smoke-page',
	approach: 'a1',
	source:
		'<script lang="ts">\n\timport Hero from \'./Hero.svelte\';\n</script>\n\n<Hero />\n<button>bare</button>\n'
});
check(
	'a local component is named as work the library must absorb',
	promotion.newComponentsRequired.some((entry) => entry.name === 'Hero'),
	promotion.newComponentsRequired
);
check(
	'a bare element is named as a missing component, not passed over',
	promotion.newComponentsRequired.some((entry) => entry.reason.includes('<button>')),
	promotion.newComponentsRequired
);
check(
	'the checklist closes the round in the ledger',
	promotion.checklist.some((step) => step.includes('release')),
	promotion.checklist
);

// ---------------------------------------------------------------------------
console.log('\ntombstones');
// --chart-tooltip-bg was the fixture until AL-027 revived it; its -admin form
// is the tombstone now, retired the other way.
const retiredToken = manifest.tombstones.find((entry) => entry.name === '--chart-tooltip-bg-admin');
check('a retired token is still answerable', Boolean(retiredToken), manifest.tombstones.length);
check(
	'and names its replacement',
	retiredToken?.lifecycle.replacement === '--chart-tooltip-bg',
	retiredToken
);
check(
	'and the decision that retired it',
	retiredToken?.lifecycle.decisionId === 'D-238',
	retiredToken
);

// ---------------------------------------------------------------------------
// The server over real stdio. Everything above ran in-process and would pass
// even if server.ts did not parse.
console.log('\nserver over stdio');

const listToolsRequest =
	JSON.stringify({
		jsonrpc: '2.0',
		id: 1,
		method: 'initialize',
		params: {
			protocolVersion: '2024-11-05',
			capabilities: {},
			clientInfo: { name: 'mcp-smoke', version: '0' }
		}
	}) +
	'\n' +
	JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) +
	'\n' +
	JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) +
	'\n';

const child = spawn('bun', ['run', join(import.meta.dirname, '..', 'src', 'mcp', 'server.ts')], {
	stdio: ['pipe', 'pipe', 'pipe']
});

let stdout = '';
let stderr = '';
child.stdout.on('data', (chunk) => (stdout += chunk));
child.stderr.on('data', (chunk) => (stderr += chunk));
child.stdin.write(listToolsRequest);

const exitCode: number = await new Promise((resolve) => {
	// The server holds stdio open by design, so it is stopped once it has
	// answered rather than waited on.
	const timer = setTimeout(() => {
		child.kill();
		resolve(0);
	}, 8000);
	child.on('exit', (code) => {
		clearTimeout(timer);
		resolve(code ?? 0);
	});
});

const listed = stdout
	.split('\n')
	.filter(Boolean)
	.map((line) => {
		try {
			return JSON.parse(line);
		} catch {
			return null;
		}
	})
	.find((message) => message?.id === 2);

const toolNames: string[] = (listed?.result?.tools ?? []).map(
	(tool: { name: string }) => tool.name
);

check('the server starts and answers tools/list', toolNames.length > 0, {
	stderr: stderr.slice(0, 400),
	exitCode
});
for (const expected of [
	'find_components',
	'find_design_memory',
	'get_component',
	'get_tokens',
	'get_layout_recipe',
	'list_surfaces',
	'review_markup',
	'apply_fixes',
	'review_library',
	'scaffold_component',
	'plan_prototype_round',
	'promote_prototype'
]) {
	check(`exposes ${expected}`, toolNames.includes(expected), toolNames);
}
check(
	'every tool describes when to reach for it',
	(listed?.result?.tools ?? []).every(
		(tool: { description?: string }) => (tool.description?.length ?? 0) > 120
	),
	toolNames
);

// ---------------------------------------------------------------------------
console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
