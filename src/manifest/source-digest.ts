/**
 * A content digest of the source files the manifest generator reads.
 *
 * The generator records it in the manifest and the MCP loader recomputes it,
 * so "stale" means the inputs changed, not that a file was touched. The loader
 * used to compare mtimes, which a fresh clone sets arbitrarily: CI failed on
 * every run with a manifest whose contents were current.
 *
 * Hashing is a read, not a parse, so the loader still never interprets a
 * .svelte file. The predicates match the generator's walks exactly; a file the
 * generator does not read (a .DS_Store, a scratch note) cannot make the
 * manifest stale, and a file it starts reading has to be added here too.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

interface SourceSet {
	dir: string;
	includes: (path: string) => boolean;
}

/** The generator's inputs, relative to the repository root. */
function sourceSets(root: string): SourceSet[] {
	return [
		{
			dir: join(root, 'src', 'components'),
			includes: (path) => path.endsWith('.svelte') || path.endsWith('index.ts')
		},
		{ dir: join(root, 'src', 'tokens'), includes: (path) => path.endsWith('.css') },
		{
			dir: join(root, 'src', 'stories'),
			includes: (path) => /\.stories\.(svelte|ts|js)$/.test(path)
		}
	];
}

function walk(dir: string, includes: (path: string) => boolean): string[] {
	const found: string[] = [];
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		if (statSync(full).isDirectory()) found.push(...walk(full, includes));
		else if (includes(full)) found.push(full);
	}
	return found;
}

/**
 * SHA-256 over each input's root-relative path and bytes, in sorted order, so
 * the result is the same on every machine and checkout. Returns null when none
 * of the source directories exist: a consumer may hold only published files,
 * and then there is nothing to compare against.
 */
export function sourceDigest(root: string): string | null {
	const present = sourceSets(root).filter((set) => existsSync(set.dir));
	if (!present.length) return null;

	const files = present
		.flatMap((set) => walk(set.dir, set.includes))
		.map((path) => ({ path, key: relative(root, path).split(sep).join('/') }))
		.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

	const hash = createHash('sha256');
	for (const file of files) {
		// The NUL separators keep "a" + "bc" distinct from "ab" + "c".
		hash.update(file.key);
		hash.update('\0');
		hash.update(readFileSync(file.path));
		hash.update('\0');
	}
	return hash.digest('hex');
}
