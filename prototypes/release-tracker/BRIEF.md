# Release tracker band — brief (AL-040)

The `release-tracker` mod (CC-041, `~/.claude/mods/release-tracker`) draws a
band above the prompt in a release's main session. It showed nine things at
once and read as neither Alfons nor Claude Desktop. This brief records the
smallest set of information the band keeps, the prototypes of that set, and
Simon's pick.

The band answers one question: **where is this release, and is anything
waiting on me?** Where a body of work stands and when it is finished is the
band's job (D-248); what it did belongs to the pane and the release report.

## The information set

Confirmed by Simon in chat on 2026-11-03, before any prototype was drawn.

### Kept on the band

| Item                          | Why it stays                                                                                                                |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Release slug                  | It is the button that opens the pane, so the band needs a label to click. The session title already carries the full title. |
| Progress as one count (`3/5`) | The one number that says how far the release has got. The bar and "5/5 done" said it twice.                                 |
| One next step, in a few words | It answers "do I need to act?": `2 running`, `blocked: TM-BUG-031`, `record the report`, `ready for you to accept`.         |

### Moved to the pane

| Item                          | Why it moves                                                                                 |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| Release title                 | The session title already shows it (`<slug>: <title>`).                                      |
| `+3 since charter`            | A note on how the scope changed; never something Simon acts on.                              |
| Task chips                    | The pane lists every task with its status. The band names a task only when it is blocked.    |
| Three close checks            | The next step already says which check comes next; the pane keeps the full list.             |
| The ledger's `next:` sentence | Long, and written for the session. The pane keeps it in full; the band shows the short form. |

### Removed

| Item         | Why it goes                                                                                                                                                |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `read 23:17` | The read time matters only when the data is out of date. The existing "progress unknown" line for a failed read stays, and is the only place a time shows. |

### The next-step phrase

The band derives the phrase from the charter, in this order; the first that
holds wins.

1. A chartered task is `blocked`: `blocked: <id>` (or `<n> blocked`).
2. A chartered task is `building` or `verifying`: `<n> running`.
3. Tasks remain but none is in motion: `<n> to start`.
4. `report recorded` fails: `record the report`.
5. `accepted` fails: `ready for you to accept`.

## The prototypes

`/dev/release-tracker/` in the dev app (`bun run dev`, port 6008). Each
approach shows the band at its real width (840px, measured from Simon's
screenshot of the band on 2026-11-03) in four states (running, blocked,
closing, ready to accept), in dark and light. `compare` puts the three
approaches under one another, state by state.

- **q1, Quiet line.** One line of text, nothing drawn: slug, count, next step.
  Status colour appears only on the next step, and only when it needs Simon.
  Buildable with today's band primitives.
- **l2, Lamp rail.** Simon's indicator lamps (the website's `AgentStatusLed`)
  replace the count's meaning with one lamp per chartered task: unlit to come,
  olive done, brass pulsing in motion, red blocked. The count stays beside them
  as text, because a lamp never carries meaning on its own (the `StatusMark`
  rule).
- **s3, Stage plates.** The release as an instruction manual's three numbered
  steps: build, report, accept. The current step is lit and carries the count
  or the next step; finished steps are ticked; later steps are dim. A small
  lamp marks the current step.

## Where the two languages pulled apart

| Question                | Alfons says                                   | Claude Desktop says                                | Winner, and why                                                                                                                                                                                                                  |
| ----------------------- | --------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Colour modes            | Dark only (`data-colour-mode="dark"`)         | Light and dark, following the system               | Claude. The band lives inside the app; a dark slab in a light app would shout. Alfons hues are re-mapped onto a light ground from Alfons primitives, with no new hex.                                                            |
| Typeface and size       | Moderat and GT America Mono, 13 to 15px rungs | The app's own sans, one size in the band           | Claude. A mod's `Text` cannot set a face or a size; the band inherits both. Hierarchy is weight and dimness only, as the host allows.                                                                                            |
| Neutral text and chrome | Bone ink, hairline grooves, rivets            | Muted card, no border, dim secondary text          | Claude. The host draws the card; the band draws nothing around itself.                                                                                                                                                           |
| Signal colour           | Toolbox olive, brass amber, girder red        | Named host colours (`success`, `warning`, `error`) | Alfons. Status hues come from Alfons, so the band matches the website's status language. The build must check whether `Text` takes a hex colour; if it does not, it maps olive to `success`, brass to `warning`, red to `error`. |
| Marks                   | Lit lamps with glass, glow and pulse (l2, s3) | Flat glyphs (`●`, `✓`)                             | Alfons, by Simon's pick of l2. The band's primitives may not draw a glow; the build task must find out, and fall back to a coloured `●` with the same pulse rule.                                                                |
| Motion                  | Only work in motion breathes                  | Little motion in chrome                            | Alfons, narrowly. Only building and verifying pulse; nothing else moves, and reduced motion stops it.                                                                                                                            |

The host frame in `shared/HostFrame.svelte` is a stand-in for the app, not
part of the design: its colours are the only literals in the round, and are
fenced there as `--host-*`.

## Simon's pick

**l2, Lamp rail**, picked by Simon in chat on 2026-11-03, from the compare
page in dark and light. One lamp was asked for by Simon during the round:
the website's indicator lamps as the task marks.

The build is **CC-042** in `claude-config` ("Rebuild the release tracker band
as the lamp rail"), which changes `hooks/register.tsx`, `hooks/release.ts`,
`hooks/register.test.tsx` and `types/index.d.ts` in
`~/.claude/mods/release-tracker`. Two points the prototype left open, settled
in CC-042's criteria:

- **Abandoned tasks.** A `wontfix` or `duplicate` task has no lamp on the band;
  the pane lists it struck through. An unlit lamp would read as work still to
  come.
- **Lamp fallback.** If the band cannot draw the glass and glow, each lamp is a
  `●` in the lamp's colour, and only building and verifying pulse.
