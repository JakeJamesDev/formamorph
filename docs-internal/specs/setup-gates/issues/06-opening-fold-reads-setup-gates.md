# 06: The Opening Fold Reads Setup Gates

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Behavior does not change, and the stored recordings of the new-game table check every result.

**What to build:** the Opening fold takes its starting facts from Setup Gates, so a new gate input reaches the game and its previews together. Nothing the player sees changes (Q1, D7; spec, The readers).

- [x] The fold gets its owners, items, Options, time and weather from the module. It lists none of them by hand. *(`setupTraitWorld`; typecheck and diff read.)*
- [x] The fold still makes and seats its own starting Item Instances and passes them in. A page-one redraw after a persona change keeps each persona's items where they were. An answer for passed-in items is not kept. *(`openingRecord.test.tsx`, 172 pass (48 s); the function takes no key and stores nothing.)*
- [x] The second settle for a Drawn Opening replaces only the time, the weather and the Drawn Opening. *(diff read: only `daypart`, `weather` and `opening` differ.)*
- [x] The equip check, the item effects and the player's early switches stay in the fold, in the same order. *(diff read: no line of those steps changed.)*
- [x] The fold still reads absent picks as none. Script test runs give the same result as before. *(`picks` reach the fold unchanged; affected node tests pass.)*
- [x] No recording and no row of the new-game table changes. *(no file under `src/test/newGameStart` changed; its tests pass.)*
- [x] A test adds a gate input to one place in the module's world and shows that Enter World and a new game both read it, or the Landed section explains which typecheck error enforces this. *(typecheck errors, see Landed.)*
- [x] No changelog fragment, because nothing a user sees changes. *(no fragment added.)*

## Landed

The fold and the module's setup stats both build their first settle from `setupTraitWorld` in `setupGates.ts`. Enter World reads the same start facts.

Guard: a new key in `SetupWorld` fails the typecheck in `setupWorldOf`, the fold's call, the new game's start and Enter World. A probe key showed this.

The diff is under 100 lines at medium effort, so the session's own read replaced the two review agents.

**Not verified**

- Nothing.

**For you**

- Nothing. No player-visible change.
