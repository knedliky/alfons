/**
 * The shape of alfons.manifest.json.
 *
 * Two classes of fact meet here, and the comments below say which is which.
 *
 * DERIVED facts are recomputable from the source tree, which is why they live in
 * the repo rather than a database and why drift is detectable by regenerating
 * and diffing (D-162). AUTHORED facts — whether a token is retired, what
 * replaced it, which decision said so — cannot be recovered from any parse, and
 * come from the `alfons` schema in Postgres, joined on at build time (AL-009).
 *
 * The join direction matters: `bun run manifest:check` recomputes only the
 * derived fields and compares them, which is how CI gates drift without a
 * database. Anything marked authored below is invisible to that check.
 */

/** Which UI surface a token is legal on. Determined by the file it is defined
 *  in, not by its selector: admin.css and public.css both define into :root. */
export type Surface = 'public' | 'admin';

/**
 * Which side of the D-238 boundary a token sits on. DERIVED from the file that
 * defines it, because a file is wholly one layer: that separation is the rule.
 *
 * `primitive` is raw material that only other tokens may read: the ground, the
 * ink and steel ramps, the eight part colours, and the literal channels and
 * shadow rungs that cannot be written as a mix. `semantic` is everything a
 * component is meant to read, including the scales components index directly
 * (`--space-${n}` from resolveGap), which is why spacing and typography are
 * semantic even though they hold raw lengths.
 */
export type TokenLayer = 'primitive' | 'semantic';

/**
 * Where a component's props were recovered from.
 *
 * Recorded rather than inferred because the two paths give different fidelity,
 * and a consumer of the manifest should be able to tell which it is looking at.
 * `interface` yields names and types; `destructuring` yields names only;
 * `none` means the component takes no props or could not be read, which is a
 * fact worth surfacing rather than an empty list worth trusting.
 */
export type PropsSource = 'interface' | 'destructuring' | 'none';

export interface PropEntry {
	name: string;
	/** Type as written in the source. Absent when recovered by destructuring. */
	type?: string;
	optional: boolean;
	/** Default from the `$props()` destructuring, when one is written. */
	defaultValue?: string;
}

/**
 * Where an entity stands. AUTHORED — no parse can distinguish these.
 *
 * `live` is a claim, not a default: an entity with no lifecycle row is
 * unannotated, which is a different and weaker statement than someone having
 * looked at an unused token and decided to keep it.
 */
export type LifecycleStatus = 'live' | 'deprecated' | 'retired';

/** AUTHORED. One row of alfons.lifecycle, as emitted. */
export interface Lifecycle {
	status: LifecycleStatus;
	/** What to reach for instead. Null for `live`, enforced by the schema. */
	replacement: string | null;
	reason: string;
	/** The decision that made the call. Non-null for anything but `live`. */
	decisionId: string | null;
	/** ISO date the judgement was recorded, not the date of the change. */
	recordedOn: string;
}

/**
 * AUTHORED. A lifecycle row whose subject is no longer in the source tree.
 *
 * The reason retirement needs a database and not a comment: --radius-md is gone
 * from spacing.css, so nothing derived can mention it, and an agent writing
 * `var(--radius-md)` would otherwise be told only that it does not exist. A
 * tombstone lets review_markup answer with the replacement and D-160 instead.
 */
export interface Tombstone {
	kind: 'token' | 'component';
	name: string;
	lifecycle: Lifecycle;
}

export interface TokenEntry {
	/** Including the leading double hyphen, as written and as referenced. */
	name: string;
	value: string;
	/** The token file it is defined in, relative to src/tokens. */
	file: string;
	/** Subject: colours, spacing, typography, elevation, motion, admin. Taken
	 *  from the filename, or from an `@category` comment in a file that holds
	 *  several subjects (primitives.css, a theme). */
	category: string;
	surface: Surface;
	layer: TokenLayer;
	/** Components referencing it. */
	referencedBy: string[];
	/** Whether another token or a rule in the token layer references it. A
	 *  token can be load-bearing without any component naming it directly —
	 *  the elevation ladder is consumed entirely by other tokens. */
	usedInTokenLayer: boolean;
	/** Whether a story references it. Kept apart from referencedBy because
	 *  "used only in a demo" is its own smell: --card-radius survives in a
	 *  story after Card itself moved to --radius-surface. Orphaned means none
	 *  of the three (AL-005). */
	usedInStories: boolean;
	/** AUTHORED. Null means unannotated — which, for a token with no consumer,
	 *  is the state AL-009 exists to empty out. */
	lifecycle: Lifecycle | null;
}

export interface ComponentEntry {
	/** PascalCase, matching the file and the barrel export. */
	name: string;
	/** Directory under src/components: atoms, layouts, forms, ... */
	category: string;
	/** Path relative to the package root, for import resolution. */
	path: string;
	propsSource: PropsSource;
	props: PropEntry[];
	/** Tokens this component references via var(). */
	tokensUsed: string[];
	/** Components this component renders. */
	composes: string[];
	/** Files in this repo importing it. Empty and exported means no in-repo
	 *  consumer, which for a library is expected; empty and NOT exported means
	 *  the component is unreachable. */
	importedBy: string[];
	/** Whether a barrel re-exports it, i.e. whether consumers can import it. */
	exported: boolean;
	/** DERIVED, from the component's leading doc comment. One sentence, taken
	 *  from after the em dash on the first line. Null when undocumented. */
	summary: string | null;
	/** DERIVED. The `Usage:` block of the doc comment, verbatim markup. This is
	 *  what get_component hands an agent, and it is the reason the block is
	 *  worth keeping accurate: it is now an API, not a comment. */
	usage: string | null;
	/** DERIVED. The `Features:` bullets, which is where a component states
	 *  behaviour its prop types cannot — theme detection, token strategy. */
	features: string[];
	/** Storybook story id, derived from the story's title. Null when no story. */
	storyId: string | null;
	/** AUTHORED. See TokenEntry.lifecycle. */
	lifecycle: Lifecycle | null;
	/**
	 * AUTHORED. Where this layout sits in the composition order (D-168).
	 *
	 * Null for everything that is not a layout. Authored because it is not in
	 * the source to be read: eight of nine layouts render no other layout, so
	 * deriving it from the compose graph produced a recipe that listed the
	 * outermost shell last and reported no error doing it.
	 */
	layoutTier: LayoutTier | null;
}

/** Outermost first. A component may not contain one from an outer tier. */
export type LayoutTier = 'shell' | 'region' | 'container' | 'primitive';

/** The order the tiers nest in, outermost first. Index is the comparison. */
export const LAYOUT_TIER_ORDER: LayoutTier[] = ['shell', 'region', 'container', 'primitive'];

/**
 * AUTHORED MEMBERSHIP, current content. A hook adds the id to
 * alfons.design_decisions only after the ledger's record_decision succeeds; the
 * generator joins the current amended words from planning's published
 * ledger_api.decisions_v1 view (D-233).
 */
export interface DesignDecisionEntry {
	id: string;
	decidedOn: string;
	level: string;
	question: string;
	resolution: string;
	rationale: string;
	superseded: boolean;
}

export interface Manifest {
	/** Bumped when the shape changes, so a consumer can refuse an old file. */
	schemaVersion: number;
	components: ComponentEntry[];
	tokens: TokenEntry[];
	/** AUTHORED. Confirmed decisions Alfons can search as design knowledge. */
	designDecisions: DesignDecisionEntry[];
	/** AUTHORED. Names that are gone from the tree but still have an answer. */
	tombstones: Tombstone[];
	/**
	 * DERIVED. Alfons tokens whose names collide with a Tailwind v4 `@theme`
	 * default, so which definition wins depends on import order.
	 *
	 * Computed from the installed tailwindcss/theme.css rather than a written
	 * list, so it tracks the dependency. This is the --font-mono case: Tailwind's
	 * default silently shadowed the brand face across four Atlas surfaces and was
	 * noticed by eye, not by any check (AL-005 C11).
	 */
	tailwindShadowed: string[];
	/** Components that could not be parsed at all. Non-empty fails the build:
	 *  a component missing from the manifest is worse than a failed build,
	 *  because the MCP would confidently report it does not exist. */
	unparsed: string[];
	/**
	 * DERIVED. SHA-256 of the source files the generator read
	 * (src/manifest/source-digest.ts). The MCP loader recomputes it and refuses
	 * a manifest whose inputs have changed since it was generated.
	 */
	sourceDigest: string;
}
