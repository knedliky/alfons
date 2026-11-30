# Motivka design (design-system) — AGENTS.md

Operational rules for any agent working in this repository. `CLAUDE.md` holds the
domain description the brain reads for routing and imports this file; keep rules
here and nowhere else.

## Project overview

The design system (`@motivka/design`, formerly Alfons) is one set of tokens and Svelte 5 components, exposed through
three surfaces over a single generated manifest.

- **The package** — `@motivka/design`, consumed at build time by SvelteKit projects.
- **The MCP server** — what agents call to discover components, scaffold new ones and have
  their markup reviewed. This is the surface that keeps the system consistent, because a
  package can be forked and drifted silently while a service cannot.
- **The catalogue** — Storybook, always live at `https://atlas.localhost/alfons`. Served as
  a static mount by Atlas's local Caddy, not by the gateway (D-170): the gateway's bearer
  token cannot be supplied by a browser for a static site's own asset requests, and
  `*.localhost` resolves to 127.0.0.1 on whichever machine asks, so the name is the
  boundary. `bun run catalogue` republishes — the mount is a bind mount, so there is
  nothing to restart.

All three read the same generated manifest. Change a token or component in `src/`, and the
manifest, the MCP answers and the catalogue follow from it.

## Build Commands

```bash
# Regenerate the manifest, then build the library into dist/
bun run build

# Regenerate alfons.manifest.json alone. Needs the cloud database: the
# manifest joins authored lifecycle from the alfons schema (D-162). Reads as
# ledger_reader — see "Where alfons lives" below.
bun run manifest

# Verify the derived half of the manifest matches the tree. Needs no database,
# which is what CI runs — see "Two halves of the manifest" below.
bun run manifest:check

# Teach the database the token and component names the tree now carries, so a
# lifecycle replacement has something to reference. Writes as alfons_writer.
# READS THE MANIFEST, NOT THE TREE — see the ordering note below.
bun run lifecycle:sync

# Normally called by the project hook. Run directly to recover or to refresh
# after making the same change through a client that does not execute hooks.
bun run design-memory:refresh --component src/components/cards/Card.svelte
bun run design-memory:refresh --decision D-182

# Type-check Svelte components and TypeScript
bun run check

# Run Storybook dev server on port 6006
bun run storybook

# Build static Storybook catalogue
bun run build-storybook
```

### The order these run in matters

After changing tokens, run them in exactly this order:

```bash
bun run format                                                          # 1
bun run manifest                                                        # 2
bun run lifecycle:sync                                                  # 3
~/.claude/scripts/apply-migration.sh supabase/migrations/<version>_<verb>_<object>.sql  # 4
```

Step 4 is a cloud migration carrying the lifecycle rows, written and applied
under D-249 (load the `database-changes` skill first); the apply script needs
`MOTIVKA_DATABASE_URL` from the Keychain item `motivka-database-url`.

Both possible inversions fail confusingly rather than loudly, which is why
they are written down.

**format before manifest.** Prettier rewrites multi-line CSS values — a long
`--cap-red` gradient reflows — so formatting after generating leaves the
manifest describing values the tree no longer has. `manifest:check` then fails
in CI on a tree that looks untouched.

**manifest before lifecycle:sync.** `sync-lifecycle-entities.ts` reads
`alfons.manifest.json`, despite its docstring saying it teaches the database
"the names the tree currently carries". Run it first and it teaches the
database the _previous_ build's vocabulary. Nothing complains at the time; the
next migration fails with a foreign-key violation on a token you can see in
the CSS, which sends you looking at the schema rather than at the order.

## Stack surprises

The versions and dependencies are in `package.json`; only the two things that
are not written down anywhere else live here.

- **Tailwind 4 has no `tailwind.config.js`.** It is configured through
  `@tailwindcss/vite` and `@theme` in CSS. Looking for the config file and not
  finding it is not a sign anything is missing.
- **Storybook 10 has no `addon-essentials`.** It was folded into core; adding it
  back breaks the build.

## Conventions

- **Australian English** in all identifiers, comments, and strings
  (`colour`, `initialise`, `behaviour`, `organise`, etc.)
- Component files: `PascalCase.svelte`
- Token files: lowercase with hyphens (`colours.css`, `spacing.css`, `base.css`)
- **Colour is authored once, in hex, and derived in oklab.** The eight part colours and
  `--foundry-black`/`--ink-900` carry exact brand hex; everything else — ramps, surfaces,
  tints, borders — is a `color-mix(in oklab, …)` off those. D-004 chose OKLCH for
  perceptual uniformity and that still holds, because the mixing happens in oklab; what
  changed under D-179 is only the authoring format of the base hues.
- **Dark is the sole colour mode.** There is no light theme and no runtime toggle;
  consumers pin `data-colour-mode="dark"` on `<html>` statically.
- **Every Alfons task's verify command ends with `bun run rules:ratchet`.** The
  pre-push hook runs the ratchet over Alfons, the website and the iOS app, so a
  seal whose verify command skips it can pass while the push fails. AL-034 did
  exactly that: three new `--font-mono` reads sealed clean and then blocked the
  push of `main` (AL-035).
- **Never name a token after one Tailwind v4's default theme declares** (D-247).
  The manifest's `tailwindShadowed` list, read from the installed
  `tailwindcss/theme.css`, must stay empty; `bun run test:rules` fails if it is
  not.

## Source of truth

Alfons is canonical. Atlas consumes it as an external dependency and does not carry a copy.

This was not always true. Between 2026-07-06 and 2026-08-02 a vendored copy lived at
`atlas/motif` as a Bun workspace, and design work continued there while this repo went
untouched — the copy reached 83 components against this repo's 59 before the fork was
noticed. The reverse-merge is recorded in D-157. **Never vendor Alfons into a consumer**;
depend on it by git URL.

Related: never `bun link` Alfons into Atlas either — it drags Alfons's dev `node_modules`
in and corrupts Atlas's esbuild signature (SIGKILL 137 / EPIPE). Repair by re-fetching
esbuild, which is also the fix if `build-storybook` dies with "the service was stopped".

## Package structure

```
src/
  tokens/
    public.css   — import manifest; order matters (colours before elevation)
    colours.css  — brand hues and semantic aliases
    typography.css, spacing.css, elevation.css, motion.css, fonts.css
    admin.css    — admin UI tokens (requires public.css)
    base.css     — global styles, typography, utilities
    form-states.css
  components/    — atoms, admin, blog, brand, cards, disclosure, feedback, forms,
                   headers, layouts, modals, navigation, overlays, pickers,
                   skeletons, stats, tables
  index.ts       — root barrel export
```

## Exports map

```json
{
	".": { "types": "./src/index.ts", "svelte": "./src/index.ts", "import": "./dist/index.js" },
	"./public": "./src/tokens/public.css",
	"./admin": "./src/tokens/admin.css",
	"./base": "./src/tokens/base.css",
	"./form-states": "./src/tokens/form-states.css"
}
```

**Types resolve from source, not from `dist`.** Both the `types` and `svelte`
conditions point at `src/index.ts`, so a consumer reads the components and
derives prop types through its own svelte2tsx. Every component is fully typed at
the consumer without the library shipping a single `.d.ts`.

Note that `dist/` is gitignored and consumers install from git, so the package
they receive has no `dist` at all — the `import` condition resolves to nothing.
That is harmless for Svelte consumers, which take the `svelte` condition, but a
non-Svelte importer would fail.

## The MCP surface

Twelve tools over the manifest, in `src/mcp/`. `bun run mcp` starts the server;
`bun run mcp:smoke` exercises every tool and then the server over real stdio.

| Tool                            | For                                             |
| ------------------------------- | ----------------------------------------------- |
| `find_design_memory`            | Components and confirmed decisions for intent   |
| `find_components`               | Ranked search in plain language                 |
| `get_component`                 | Props, slots, variants, usage, story link       |
| `get_tokens`                    | Tokens legal on a surface                       |
| `get_layout_recipe`             | Composition order by tier                       |
| `list_surfaces`                 | What is legal where, before picking a component |
| `scaffold_component`            | A new component that already passes the rules   |
| `review_markup` / `apply_fixes` | The rules, over source text                     |
| `review_library`                | Findings about Alfons itself, not about markup  |
| `plan_prototype_round`          | Five seeded approaches for `/dev/<page-name>`   |
| `promote_prototype`             | What the library must absorb before a win ships |

The server **refuses to start** on a manifest that is missing, stale, of the wrong
schema version, or carrying unparsed components. Silence from a lookup service is
indistinguishable from a true negative: an agent that gets an empty `find_components`
concludes the component does not exist and writes its own.

### Self-updating design memory

The project hook in `.claude/settings.json` listens after successful file writes and
ledger calls (D-182). A write under `src/components/**/*.svelte` regenerates the
manifest and then synchronises the entity vocabulary. A successful
`mcp__ledger__record_decision` call first admits its allocated decision id to
`alfons.design_decisions`, then regenerates the manifest. Failed calls, drafts and
unrelated writes do nothing.

The hook is only an event adapter. `scripts/refresh-design-memory.ts` owns the actual
ordering, locking and idempotence and can be run directly by clients that do not execute
Claude project hooks. It never infers a decision: repeated practice becomes searchable
design knowledge only after someone explicitly records the decision in the ledger.

Manifest replacement is atomic, and the MCP validates and adopts a newer snapshot
between calls. Runtime tools still read only `alfons.manifest.json`; Postgres remains a
build-time dependency.

## The dev surface — prototyping rounds

`bun run dev` serves `src/dev/` on port 6008 under base `/dev` — a fourth way
into the system, for exploration rather than consumption. A **round** is five
distinctly different prototypes of one page, each built by its own agent,
rendered production-accurately (same stylesheet stack and load order as the
catalogue) at `/dev/<page-name>/<approach>`. The `/prototype` skill runs the
whole loop: discovery one question at a time, one ledger release per round
(`proto-<page-name>`, D-129), five parallel agents, an honest report of the new
components each approach would require, promotion of the winner.

- **No registry.** Rounds are discovered from the tree:
  `prototypes/<page>/round.json` plus `prototypes/<page>/<a1..a5>/Page.svelte`,
  globbed by the dev app, so provisioning is writing files and HMR does the
  rest. `plan_prototype_round` generates them; do not hand-write the shells.
- **Prototype markup imports `@motivka/design` by name** — the dev Vite config
  aliases it to `src/`, so a winning page moves to a real consumer unchanged.
- **The glow contract**: `data-alfons-working="what you are composing"` on the
  region under construction draws an animated `--accent` outline with that
  label, which is how a build is watched live. Remove the marker when done.
  The floating pager (and the `[` / `]` keys) moves between approaches; both
  overlays are dev chrome in `src/dev/`, never library components.
- **The public URL is Atlas's to serve.** `atlas.localhost/dev/*` needs a
  reverse-proxy block to `localhost:6008` in Atlas's Caddyfile — that file
  lives in the Atlas repo, same boundary as the catalogue mount (D-170). Until
  it exists there, use `http://localhost:6008/dev/` directly.
- `prototypes/` is working space: a round lives on its release branch and is
  deleted at promotion, its reasoning recorded in the release document.

## Review Checklist

These are no longer prose. Each is a rule in `src/rules/`, with a fixture proving it
fires and a fixture proving it does not fire on correct code — `bun run test:rules`.
Advisory in v1 (D-159); promotion to blocking waits on a measured false-positive rate,
which `bun run rules:baseline` records against Atlas.

Advisory for consumers, that is. Inside this repo the three `svelte5-runes` cases are
already blocking: `eslint.config.js` expresses them as `no-restricted-syntax` selectors,
so `bun run lint` fails on `export let`, `$:` or `createEventDispatcher` here regardless
of D-159. Note the selector for `$:` is `SvelteReactiveStatement` — `LabeledStatement`
is what you would reach for and it matches nothing, failing silently.

| Rule                    | Catches                                                      |
| ----------------------- | ------------------------------------------------------------ |
| `raw-value`             | A literal colour or length where a token holds that value    |
| `admin-token-on-public` | An `--admin-*` token on a public surface                     |
| `unknown-token`         | A `var()` naming neither a token nor a local property        |
| `retired-token`         | A retired or deprecated token, with replacement and decision |
| `tailwind-shadow`       | A token name Tailwind v4's default `@theme` also defines     |
| `raw-element`           | A bare `<button>`/`<input>`/`<select>` where an atom exists  |
| `layout-nesting`        | A layout containing one from an outer tier                   |
| `svelte5-runes`         | `export let`, `$:`, `createEventDispatcher`                  |

**No rule matches source text.** The Svelte compiler parses markup and scripts, postcss
parses style blocks, postcss-value-parser reads values. This is not fastidiousness: a
hand-rolled scanner for the same job was wrong twice during AL-001, and all four of its
failures — tabs, `--border` matching `--border-glass`, component-local properties, and
`var(--x, 1rem)` fallbacks — are fixtures.

`bun run test:scaffold` scaffolds a component and then reviews it, which is what keeps
the fast path and the compliant path the same path.

## Two halves of the manifest

`alfons.manifest.json` carries two classes of fact, and they have opposite failure modes
(D-162).

**Derived** — components, props, tokens, values, story ids, importers. Recomputable from
the tree, so the tree is their authority and drift is a diff. `bun run manifest:check`
recomputes these alone and compares; it needs no database, which is why CI runs it.

**Authored** — whether a token is `live`, `deprecated` or `retired`, what replaced it, and
the decision that said so. Nothing can recover this from a parse: a retired token and an
unadopted one look identical. These live in the `alfons` schema in the cloud database,
and `bun run manifest` joins them on at build time.

### Where alfons lives

Since 2026-11-02 (AL-037, D-251) the `alfons` schema is in the Supabase project `motivka`,
created by `supabase/migrations/`. The local `context` database keeps a frozen copy:
`migrations/0015` refuses every write to it, the superuser's included, and `context_reader`
can no longer read it. `migrations/0001`–`0015` are history; never add a sixteenth.

`scripts/psql.ts` holds the two connections, each from an environment variable or else
the Keychain:

| Path   | Role            | Variable              | Keychain item                |
| ------ | --------------- | --------------------- | ---------------------------- |
| Reads  | `ledger_reader` | `LEDGER_DATABASE_URL` | `ledger-reader-database-url` |
| Writes | `alfons_writer` | `ALFONS_DATABASE_URL` | `alfons-database-url`        |

Reads go through `ledger_reader` because the manifest joins `alfons.design_decisions` onto
`ledger_api.decisions_v1` in one query, and that role sees both. Every alfons table has
row-level security on, with one select policy for `ledger_reader`; any other non-owner role
sees **zero rows and no error**, and the generator treats an empty lifecycle as legal. So
probe a new connection by asserting row counts, never by seeing that a query ran. A session
whose `LEDGER_DATABASE_URL` still names `context_reader` fails loudly with "permission denied
for schema alfons": open a fresh shell, or unset it so the Keychain is used.

Postgres is therefore a **build-time dependency and never a runtime one**. The MCP server
and every consumer read the emitted file. Never make a consumer reach the database.

A lifecycle row whose subject is gone from the tree is emitted as a **tombstone**, which is
what makes deletion safe: `var(--chart-tooltip-bg)` gets answered with "retired, use
`--chart-tooltip-bg-admin`, see D-165" rather than with silence.

## Retiring a token or component

Removing something is a decision, and the reason has to survive the removal. Three
retirements — light mode, the accent-tinted focus ring, and the fourth frost level — were
recorded only as comments in CSS, and a later reader misread all three as accidental loss.

The schema now enforces the rule the prose used to only ask for: `alfons.lifecycle` refuses
a `deprecated` or `retired` row without a foreign key to `ledger.decisions`. So record the
decision first, then write the row. Do not leave the definition behind unannotated.

All 110 tokens that once had no consumer are now classified, along with the 2 the deletions
orphaned in turn — 27 were live all along and consumed by Atlas, 49 are deprecated, 36 were
retired and deleted. Note the first group:
`referencedBy` is **repo-local**, so a token used only by a consumer repository looks
orphaned here. Grep the consumers before concluding anything is dead.

`referencedBy` is also **.svelte-only**, which is the sharper edge of the same knife (D-171,
finding 4). A token consumed from `base.css`, from Atlas's `app.css` or from a `.ts` module
reads as orphaned no matter which repository you stand in. Every `--type-*` composite is in
this position: `base.css` sets `h1` with `font: var(--type-display)` and the manifest still
counts it unreferenced. Do not treat a zero as evidence.

### Four ways a token is used that a grep will not show you

D-181 deleted 100 tokens and needed three passes to do it safely, because each pass found
a class of consumer the previous one could not see. Before removing anything, check all
four — the last two are the ones that would have shipped a silent break, since a `var()`
naming a deleted token is invalid at computed-value time and simply falls back rather
than erroring.

1. **A rule in a file that also defines tokens.** `base.css` lives in `src/tokens` and
   defines nothing. Definition and consumption are properties of a _declaration_, not of
   a file.
2. **A component-local property fed by a token.** `--pill-tint: var(--category-agents)`
   in `Pill.svelte` is consumption; strip it as a "declaration" and all six
   `--category-*` tokens vanish from the analysis.
3. **A name in a string literal.** `Select.svelte` calls
   `getThemeToken('--input-bg', '--admin-bg')`. No `var()` anywhere.
4. **A name that does not exist until runtime.** `resolveGap` in `components/layouts`
   builds `var(--space-${n})` from a `Gap` type permitting 1 through 10, so `--space-9`
   is reachable from a typed public API while appearing in no stylesheet. A rung of a
   programmatically indexed scale is never unused.

## The Meccano retune (D-179, D-180)

The current visual language. Alfons was retuned to it on 2026-08-05, and the thing worth
knowing before reading the token files is that **Meccano is not a foreign system** — it is
this palette, renamed and re-tuned. `--girder-red` is `--fire-engine-red`; `--pulley-blue`
is `--sky-blue`; `--foundry-black` is byte-identical to the old `--hex-dark`. That is why
the whole retune is a value swap at the primitive layer and Atlas re-skinned without a
component change.

Three rules that are easy to breach because nothing enforces them:

- **A hue is defined once**, under its part name. The `--hex-*` family and the pre-retune
  brand names were aliases through the migration and are now deleted (D-181). Never
  reintroduce a second name for a colour that already has one — that pairing is what
  D-157 spent a release undoing, and what D-181 spent one removing.
- **Text on plastic is not a free choice.** Light and mid plastics (pulley, pinion, brass,
  gantry, toolbox) take `--foundry-black`; girder, flange and boiler take `--ink-900`.
  Getting it backwards is the most legible way to look off-brand.
- **Focus is `--focus` (pulley blue), never the accent.** Red is reserved for the thing
  that acts.

Buttons are panel caps and cards are riveted plates; the material tokens for both live in
`elevation.css` with the reasoning beside them. There is no glassmorphism outside the dialog
overlay, so the frost scale is pinned to `0px` rather than retired — see the note on it,
which is the same argument D-160 made for the radii before D-180 brought them back.
