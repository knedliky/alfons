/**
 * Behaviour tests for the MCP loader's staleness check.
 *
 * The check used to compare mtimes, and a fresh clone stamps files in whatever
 * order it writes them, so CI refused manifests whose contents were current.
 * These pin the replacement: only a change to a file the generator reads makes
 * a manifest stale, and touching a file never does.
 */
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sourceDigest } from '../src/manifest/source-digest.ts';
import { assertManifestFresh, loadManifest } from '../src/mcp/manifest.ts';
import type { Manifest } from '../src/manifest/types.ts';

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

function refuses(manifest: Manifest, root: string): boolean {
	try {
		assertManifestFresh(manifest, root);
		return false;
	} catch {
		return true;
	}
}

/** A minimal source tree with one file of each kind the generator reads. */
function sourceTree(): string {
	const root = mkdtempSync(join(tmpdir(), 'alfons-freshness-'));
	for (const dir of ['components/atoms', 'tokens', 'stories']) {
		mkdirSync(join(root, 'src', dir), { recursive: true });
	}
	writeFileSync(join(root, 'src/components/atoms/Button.svelte'), '<button>Go</button>\n');
	writeFileSync(
		join(root, 'src/components/atoms/index.ts'),
		"export { default } from './Button.svelte';\n"
	);
	writeFileSync(join(root, 'src/tokens/colours.css'), ':root { --accent: #c00; }\n');
	writeFileSync(join(root, 'src/stories/Button.stories.ts'), 'export default {};\n');
	return root;
}

function manifestFor(root: string): Manifest {
	return { sourceDigest: sourceDigest(root) } as Manifest;
}

const root = sourceTree();
try {
	console.log('source digest');
	const generated = manifestFor(root);
	check('accepts a manifest generated from the current tree', !refuses(generated, root));

	const future = new Date(Date.now() + 86_400_000);
	utimesSync(join(root, 'src/components/atoms/Button.svelte'), future, future);
	utimesSync(join(root, 'src/tokens'), future, future);
	check('accepts it after sources are touched but not changed', !refuses(generated, root));

	writeFileSync(join(root, 'src/components/.DS_Store'), 'finder noise');
	writeFileSync(join(root, 'src/tokens/notes.md'), 'not a stylesheet');
	check('ignores files the generator does not read', !refuses(generated, root));

	writeFileSync(join(root, 'src/tokens/colours.css'), ':root { --accent: #0c0; }\n');
	check('refuses it after a token file changes', refuses(generated, root));

	const regenerated = manifestFor(root);
	writeFileSync(join(root, 'src/components/atoms/Card.svelte'), '<div></div>\n');
	check('refuses it after a component is added', refuses(regenerated, root));

	check('refuses a manifest from before the digest existed', refuses({} as Manifest, root));

	const empty = mkdtempSync(join(tmpdir(), 'alfons-freshness-empty-'));
	try {
		check('skips the check when no source tree is present', !refuses({} as Manifest, empty));
	} finally {
		rmSync(empty, { recursive: true, force: true });
	}
} finally {
	rmSync(root, { recursive: true, force: true });
}

console.log('committed manifest');
try {
	loadManifest();
	check('the committed manifest matches this tree', true);
} catch (error) {
	check('the committed manifest matches this tree', false, String(error));
}

if (failures) {
	console.error(`\n${failures} check(s) failed`);
	process.exit(1);
}
console.log('\nall checks passed');
