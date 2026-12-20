# Spec: Prelude Cost

Status: done
Status note: 2026-12-20 · tickets 01–03 · last landing 66bace135 · Review: spec text corrected; 4 gaps deferred to the backlog. Gates green on 2026-12-20.
Spec session: prelude-cost — spec

## Problem Statement

CI goes red on and off on one test: an owner-scoped **Script** on a large world must cost no more than 1.5 times the same Script on an empty world. CI measured 1.62× on 2026-12-20. Locally it runs about 1.4×, with runs of identical code spreading by up to 0.2×, so the test passes or fails by machine load. A red CI hides real failures behind a known one.

The cost is real, not test noise. A bisect over 14 commits, three runs each, put the ratio at 1.16–1.21× until Script Landing Freeze changed the sandbox:

| Commit | Ratio |
|---|---|
| Before ticket 10 | 1.16–1.21× |
| Ticket 10, Change the Sandbox Contract | 1.26–1.31× |
| Ticket 11, Move the Sandbox into a Worker | 1.30–1.45× |
| Later commits | 1.29–1.58×, noise |

Measured split of one run (minimum of 31 runs, in-process as Vitest runs it):

| Part of the run (ms) | Empty world | Large world | Added |
|---|---|---|---|
| Program assembly | 0.18 | 0.28 | +0.10 |
| **Build and stringify the shipped values** | 0.01 | 0.52 | **+0.51** |
| **Clone into the sandbox** | 0.03 | 0.39 | **+0.36** |
| of which the roll draws | 0.003 | 0.30 | +0.29 |
| of which the shipped values | 0.013 | 0.064 | +0.05 |
| QuickJS evaluates the program | 4.32 | 4.95 | +0.63 |
| Other sandbox work | 0.53 | 0.63 | +0.10 |
| Result back and decoded | 0.05 | 0.06 | 0 |
| **Total** | **5.20** | **7.04** | **1.35×** |

- **Everything kept is built up front.** Since ticket 10, the host builds every value a kept prelude group registers before the run, because the sync engine cannot ask the host mid-run. The large world ships 399 values (210K characters). This Script reads 2 of them.
- **The word `owner` keeps the whole cast.** The diet keeps the entities group for `owner`, and with it placeholders, world, media, items and effects, plus locations through items. The placeholders group then ships every entity's, dictionary's and item's placeholder subtree. So all 26 residents and 64 items ship for a Script that reads only its owner.
- **The roll draws ship as a structure.** Every placeholder node's draw (88.6K characters as JSON) is structured-cloned into every run that keeps placeholders, even when the code never calls `roll()`. Before ticket 10, `roll()` asked the host.

## Solution

Two changes, each useful on its own:

1. **Roll draws ship as one string.** The host sends the draws as one JSON string. The sandbox parses it on the first `roll()`. A run that never rolls never parses it. Cloning a string costs a fraction of cloning the structure.
2. **Owner-only reach.** When a Script reaches the entities group only through `owner`, and uses only `owner` members that need nothing outside the owner, the run ships the owner's own values and none of the other entities. Any doubt keeps today's full shipping.

Together these should bring the large-world run back near 1.2×, the level before ticket 10. The test's 1.5× limit stays.

## User Stories

1. As a player in a large world, I want each owner-scoped Script to run as fast as in a small world, so that a turn with many such Scripts lands without a longer freeze.
2. As a player, I want the same Script results after this change, so that my playthroughs land exactly the same stats, traits and writes.
3. As a world author, I want a Script that reads `owner.stats`, `owner.placeholders` or `owner.traits` by dot access to get the faster path with no change to my code, so that I don't have to learn a new rule. Destructured or bracket reads keep today's speed.
4. As a world author, I want a Script that reaches other entities to keep working exactly as today, so that the speed-up never costs me a missing value.
5. As a world author, I want a Script that calls `roll()` to draw from the same weights as today, so that random results keep their distribution.
6. As a world author, I want a Script that never calls `roll()` to stop paying for the roll draws, so that plain Scripts get cheaper.
7. As a world author using `owner[expr]`, `this`, `eval` or passing `owner` to a function, I want full shipping as today, so that dynamic reads stay correct.
8. As a developer, I want the prelude cost test to pass with margin on CI, so that a red CI means a real failure.
9. As a developer, I want a test that fails when an `owner` member is wrongly allowed into the owner-only reach, so that a future member that reaches other entities can't slip in.
10. As a developer, I want a test that fails when the fallback to full shipping is removed, so that the safety rule is guarded.
11. As a developer, I want every bundled world's Scripts to land byte-identical results before and after, so that parity is proven on real content.
12. As a developer, I want before and after per-run times from the app's Worker path, so that I know the player-facing run got faster, not just the in-process test.
13. As a maintainer, I want the 1.5× limit kept as it is, so that the fix is measured against the same bar the spec was closed against.

## Implementation Decisions

- **Rulings (grill, 2026-12-20):**
  - **Q1.** Scope is the two changes above. A cross-run cache of built values was rejected: it helps this test more than a real turn's first run.
  - **Q2.** The done bar is ≤1.3× locally (median of 3 runs), CI green on its next 3 runs, and byte-identical bundled-world parity. The 1.5× limit stays.
  - **Q3.** This is a new spec. Script Landing Freeze stays closed.
  - **Q4.** The app's Worker path is measured before and after.
  - **Q5.** The shape is an owner-only reach, word-based like today's diet. Shipping only the entities a Script names by literal id was rejected as a harder reach analysis.
  - **Q6.** When the scan can't follow the code, the run falls back to today's full shipping.
  - **Q7.** Proof is bundled-world parity, a per-member equality test, and mutation checks on both the member list and the fallback.
- **Rulings (ticket 02, 2026-12-20):**
  - **Q8.** When the code also keeps the dictionaries group, the placeholder map keeps each book's root too. Dictionaries reach no entity, so they need no fallback.
  - **Q9.** Under owner-only reach the placeholders group stays, because the entities prelude calls it while it builds. Its map holds only what the code uses: the owner's root when `owner.placeholders` is used, the top level when bare `placeholders` is named, and the book roots under Q8. Code that uses none of these ships an empty map and an empty draw list.
  - **Q11 (user, 2026-12-20).** Ticket 01 could not land alone: the cost test stayed red under load, and prepare cannot waive a test. Ticket 01 was stacked under ticket 02, and the two landed as one commit.
  - **Q10.** Parity needs both checks: the existing diet-off against diet-on bundled test, and a one-off probe from the base commit to the branch head. The probe also covers ticket 01's change, which the diet switch does not.
- **Roll draws.** The roll rule's shipped state changes from a list of draw records to one JSON string of that list. The sandbox side parses it once, on the first `roll()` of the run, and reads from the parsed list after. The draw logic and the random source are unchanged. Only the roll hook reads the draws. The host now stringifies the draws each run, so the ticket measures build plus clone, not the clone alone.
- **Owner-only reach in the prelude diet.** The diet gains a reach between "entities dropped" and "entities kept": the entities group is kept for the owner alone. It applies only when all of these hold:
  - the code names `owner`;
  - outside `owner` member names, the code names nothing else that reaches the entities group (`entities`, `persona`, and the words that reach locations, items, opening, currencies and effects). A word right after `owner.` or `owner?.` is a member name, not a group word. Without this exemption, `owner.location` matches the locations word and always falls back;
  - every `owner` use is a dot access (`.` or `?.`) to a member on the allowed list;
  - none of today's full-program conditions hold (dynamic reach, `this`).
- **Scan rules.** The scan reads the code-only text, as the diet does. It falls back when:
  - an `owner` use is a bracket access, because the code-only pass blanks string keys;
  - `owner` is destructured, spread, passed to a function or `Object.keys`/`JSON.stringify`, or used bare;
  - the code-only text holds fewer `owner` words than the raw text, the same guard the stats diet uses for a misread `/`;
  - the code holds a `\`.

  A template's `${owner.x}` counts as code. Because of the word-count guard above, an `owner` word in a string or comment falls back. The scan also falls back on `x.owner` (another object's `owner` field), `const owner` and `{ owner }`.
- **Allowed members and what each needs.** Owner-only reach replaces the entities group's static needs with each used member's needs:

  | Member | Needs |
  |---|---|
  | id, category, type, name, aliases, pronouns, kind, action, inScene, met, location (text), following, waiting, held, knownIn, knownInPlaces, description, summary, `stats`, `traits` | nothing |
  | `placeholders` | the owner's placeholder subtree |
  | the entity verbs | the world group, where the entity write lives |

  Members that reach other groups stay off the list: `items`, `effects`, `removeEffects`, `body`, the media fields, `layers` and `instances`. The implementing ticket confirms each row against the entity view and lists what it confirmed.
- **What ships under owner-only reach.** This covers every place the large world's cost comes from, not only the entity values:
  - **Entities.** Only the owner's entry. Each owner kind keeps what it needs:
    - for a named entity, the entity list keeps the owner's name, because the owner is read from that list;
    - for the persona, the persona data stays;
    - for an own entry, the entity list empties.

    The persona's data ships only when the owner is the persona.
  - **Placeholders.** The flattened map takes only the owner's root, plus the world's top level when the code also names bare `placeholders`. The draws shrink to the nodes that ship.
  - **Other groups.** Groups that no used member needs are dropped, and the code's own words decide the rest, as today.

  The ticket measures what still ships, in values and characters, and reports it.
- **Fallback.** If any condition fails, the run keeps today's behavior exactly. There is no partial owner reach.
- **No contract change.** The sandbox contract from ticket 10 (shipped state, shipped data, round trips, notify) stays. Only what the host puts in it changes.

## Testing Decisions

- **Good tests** check what a Script returns and lands, and how long a run takes. To check what ships, a test captures the state and data handed to the sandbox runner, through a mocked runner, and measures them. The dev-only host-call record shows only which hooks ran, so it can't show what was built.
- **Seam 1, the Script run entry point.** It carries:
  - the existing prelude cost test, unchanged;
  - a per-member equality test: on the large world, a Script reading each allowed `owner` member returns the same value under owner-only reach as under full shipping;
  - roll tests: draws and their distribution are unchanged under a pinned random source, and a run without `roll()` never parses the draws, shown by a spied parse on the sandbox side;
  - shipping tests: through the mocked runner, an owner-only run on the large world ships only the owner's entry, the owner's placeholder subtree, and the matching draws, and a fallback run ships what it ships today.
- **Seam 2, the diet's kept-groups decision.** A table of code samples, each with the expected reach: owner-only, full, or dropped. It covers each fallback case: a member outside the list, `owner[expr]` and `owner["stats"]`, destructuring, spread, `owner` passed to a function, `owner` beside `entities` or `persona`, a `\` in the code, `this`, and eval. It also covers the cases that must take the reach: `owner.location`, `owner?.stats`, and `${owner.name}` in a template.
- **Mutation checks (test-bar).** Adding a member that reaches other entities to the allowed list must fail a test. So must removing the fallback, and so must reading the roll draws eagerly.
- **Parity.** The 8 bundled worlds' Scripts run at the base commit and after, under a pinned random source. Every stat, trait and write must be identical. Prior art: ticket 10's one-off parity probe, 24 runs and 0 diffs.
- **Seam 3, the app check.** The `script-landing-big` Playwright perf fixture reports per-run Worker times before and after. It reports numbers and does not gate.
- **Prior art:** `statCodeExecutor.preludeCost.test.ts`, `statCodeExecutor.preludeDiet.test.ts` ("builds only the stats the run keeps"), `preludeDiet.bundled.test.ts`, and `statCodeExecutor.shipped.test.ts`.

## Out of Scope

- Lazy reads mid-run on the sync engine. That needs SharedArrayBuffer and cross-origin isolation, or the slower Asyncify engine.
- A cache of built values across runs (Q1).
- Shipping only the entities a Script names by id (Q5).
- Raising or lowering the 1.5× limit.
- QuickJS evaluation time of the preludes themselves, about 4.3 ms of the empty run.
- The eslint rule test that also went red on CI on 2026-12-18 and 2026-12-19. It is a separate failure and green since 168994684.

## Further Notes

- The bisect and profile ran on 2026-12-20 at HEAD 6eafbbc99. The profile's estimate with both changes is 6.17 / 5.20 = 1.19×.
- CI is slower than a dev machine, but the same deltas apply: Vitest runs in-process there too.
- Script Landing Freeze ticket 10 accepted the build cost "until ticket 11 moves evaluation off the main thread." Ticket 11 did, so in the app the cost no longer blocks drawing. It still adds to each run's time and to every turn's total.
- **Outcome (ticket 03).** The cost test runs at 1.12× (median of 3). The `script-landing-big` fixture shows no Worker-path change in either direction. Its `evalMs` covers only QuickJS evaluation, and its chain times spread between runs more than the saving of about 1 ms per run.
