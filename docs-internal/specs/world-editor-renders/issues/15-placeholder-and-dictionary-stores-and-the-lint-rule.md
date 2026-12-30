# 15: Placeholder and Dictionary Stores, and the Lint Rule

Status: ready-for-human
Blocked by: 12, 13, 14
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: D9 settles the split, and the repo's own lint rules are the example for the last step.

**What to build:** A placeholder field redraws only when its vocabulary changes. The placeholder and dictionary stores split into stable calls and per-value reads (spec, D9). A lint rule then refuses the whole-world hook in editor files (D8).

- [x] A field reads the vocabulary it shows; the placeholder tree and the dictionary tree read the lists.
- [x] `PlaceholderField` holds no whole-world read. Tickets 12 to 14 leave it for this ticket.
- [x] No row still names a part only because another ticket's file read the whole world. Tickets 12 to 14 list such rows in their Landed sections.
- [x] The Location write row in `itemsLocations.rows.ts` holds the detail still. Ticket 13 left it open because `PlaceholderField` read the whole world.
- [x] The Stats and Traits write rows in `areaTabs.rows.ts` hold the detail still, for the same reason. The Stat script box reads the currency names, which is correct, so the Stats row writes a list that box does not read.
- [x] A write to items or bodies does not redraw an open Pins tab on a location. `useTraitStore` subscribes to both; the tab uses `usePinWorld`, which ticket 14 added. A row shows it.
- [x] The Effect's Tags field and `useStatEditorWorld` read only the values they show. A write to items, dictionaries or entity groups does not redraw the inner fields of the Effects detail. A row shows it.
- [x] The library editors provide their own stores through the same interface, and their tests pass unchanged.
- [x] Row in both layouts: typing an entity's name while a placeholder field shows does not redraw that field, unless its vocabulary changes.
- [x] After a rename of an entity and of a stat, a test reads the new name in every open part that prints it (spec, user story 21). Ticket 12 left this open: its rows show the redraw, not the text.
- [x] The lint rule refuses both forms of the whole-world hook in editor files, with no exception and no disable comment. Game files still pass.
- [x] The lint rule also refuses `useLiveWorldData` in every editor file except the three that D8 allows. The rule's configuration names those files.
- [x] Every row of the spec's redraw table has a test in both layouts.
- [x] The glossary's Placeholder Store entry names the read side too.
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
- [x] The Landed section gives the `typing` step of the editor-speed harness for the base and the branch at 6x.
- [x] The Landed section gives the time of all World Editor test files on server-pc beside the spec's 585 s.

For you: Type in a panel full of placeholder fields in a large world. The letters should keep up with you.

## Landed

**What changed**

- The placeholder and dictionary stores give stable calls and one read per value. The reads live in `placeholderStoreHooks.ts` and `dictionaryStoreHooks.ts`.
- `PlaceholderField` reads pin rows, not the trait, location, stat and option lists. A pin write reads the store when it runs.
- The module-boundary rule refuses `useGameData`, `useGameDataOptional` and `useLiveWorldData` in editor files. `GAME_WORLD_READERS` in `eslint.config.js` names the game files.
- The feedback route of the site now reaches `placeholderStoreHooks` and `storeSlice`. Its ceiling went from 114 to 117, and both are reviewed contexts.

**Limits**

- The script boxes on the Effects Scripts tab still redraw on a write to items, dictionaries or entity folders. They complete against those names, as the Stat script box does with currencies.
- The rename test reads the list and the detail of the renamed row. It does not open the Test Bench, Find or a script box.

Test times on server-pc, with both runs at the same time and two workers each. All ten files passed on both sides.

| Test file (`WorldEditor.<name>.test.tsx`) | Base `adaf6ecb6` | Branch |
|---|---|---|
| fieldIdentity | 16.0 s | 15.6 s |
| authoringTour | 10.1 s | 10.0 s |
| scriptsTab | 16.5 s | 16.8 s |
| openingsTab | 10.1 s | 9.8 s |
| autoSave | 7.3 s | 7.1 s |
| tourStart | 2.8 s | 2.8 s |
| scriptSurfaces | 7.8 s | 7.7 s |
| historyFieldPulse | 9.8 s | 9.8 s |
| history | 6.3 s | 6.4 s |
| findFocus | 4.8 s | 4.7 s |
| Whole run | 63.3 s | 62.8 s |

**All World Editor test files**

| | Base | Branch | Spec |
|---|---|---|---|
| Files | 102 | 103 | 93 |
| Sum of file times | 383.1 s | 382.5 s | |
| Whole run, two workers | 294.5 s | 295.6 s | 585 s |

The branch run had two failures in a new redraw row, whose expected list was wrong. The corrected file passes all 243 tests.

**Typing step at 6x**

Five alternating pairs on the main PC. Each figure is the median.

| | Base | Branch |
|---|---|---|
| Typed | 8,206 ms | 8,054 ms |
| Settled | 11,106 ms | 10,875 ms |
| Latency p50 | 192 ms | 192 ms |
| Latency p95 | 280 ms | 264 ms |
| Blocked | 5,038 ms | 4,863 ms |

Runs of one side differ by more than the two sides do. The harness shows no change.

**Changed test helpers, mocks and tests**

- `libraryEditor.noWorld.test.tsx`: the hook table names the four new hooks.
- `PlaceholderManager.test.tsx` and `.rename.test.tsx`, `DictionaryManager.test.tsx`: their mocks target the new hooks modules.
- `PlaceholderField.pinStops.test.tsx`: it mocks the per-value world hooks.
- `areaTabs.rows.ts`, `itemsLocations.rows.ts`, `worldWrites.rows.ts`: rows hold details still, and new rows.
- `bundleBoundary.test.ts` and `helpPreset.files.txt`: the site module changes above.
- New: `WorldEditor.renameParts.test.tsx`, `PlaceholderField.pinWrite.test.tsx`, `placeholderStoreHooks.test.tsx`.

**Not verified**

- The running app. Only tests and the harness checked the change.

**For you**

- Type in a panel full of placeholder fields in a large world. The letters should keep up with you.

**Mutation check**

- M1 tested-elsewhere: src/views/WorldEditor.redraws.test.tsx
- M2 tested-elsewhere: src/views/WorldEditor.redraws.test.tsx
- M3 same-behavior: the fault forces part of the condition true. A store is whole or null, so null still gives no calls.
- M4 known-debt: no test drags a placeholder that the world's own fields place. This ticket only gave the call one identity.
- M5 test: creates a placeholder in that owner’s list
- M6 test: creates a placeholder in that owner’s list
- M7 same-behavior: a store is whole or null, and both forms give no calls for null.
- M8 tested-elsewhere: src/views/WorldEditor.redraws.test.tsx
- M9 tested-elsewhere: src/lib/chipVocabulary.blueprints.test.tsx

The check reports M9 as missed. By hand, the same fault fails four tests in that file.
- M10 test: names its chips with the item’s placeholders
