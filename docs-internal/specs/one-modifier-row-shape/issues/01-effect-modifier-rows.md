# 01: Effect Modifier Rows

Status: done
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: one shape change through the settle, breakdown, trait chain, Bodies and panel, where row order and save conversion must not drift.

## What to build

An Effect stores one `modifiers` list of stat, trait and Body rows, in the author's order, with no duration on a row. The three old lists and their row types are gone. Every reader takes its rows by kind from the one list, and everything in play stays as it was.

The Effect panel's Changes tab reads Modifiers with the TrendingUpDown icon and keeps its value. Its rows are the shared sentences. "Add a modifier…" opens Stat, Trait and Body directly. The list is shared with the trait panel's, not copied from it. The old section facts sit behind the label's ⓘ under the editor-field-help rule. The Hidden and Stack hints say "modifiers".

No migration for the three-list form. Emberwatch, dev fixtures, test helpers and probe inputs are converted directly. The migration of 3.9.0 timed item rows writes the new shape.

The spec's "Effects" and "Effect panel" sections hold the details. Check the editor-field-help effort for a running ticket on the Effect panel before the first edit.

## Acceptance criteria

- [x] Each kind reads as a sentence with no When and no duration; rows of mixed kinds keep the order they were added in. (`EffectManager.test.tsx` "reads each kind as a sentence" and "keeps rows of mixed kinds in the order")
- [x] "Add a modifier…" offers Stat, Trait and Body, never Effect; Add Body is absent with no Body and disabled once the Effect has one; an empty list shows "No modifiers yet". (`EffectManager.test.tsx`, and the menu read at 1440 and 390px)
- [x] The tab reads Modifiers with the icon; dev-route, deep link, search and undo open and frame the right row. (`WorldEditor.historyFieldPulse.test.tsx` "opens an Effect's Modifiers tab", `devRouter.test.ts`, the tab map test; frames. Search has no Effect row targets, before or after)
- [x] `parseEffects` drops unknown kinds, Apply Effect rows, row durations and every Body row after the first. (`effects.test.ts`)
- [x] Runtime suites pass with fixtures moved and no expected outcome changed; any changed expectation is listed in Landed with its reason. (affected suites green in prepare. Changed expectations are the stored shape, the tab name and the new Add and token controls in the panel tests; no played outcome changed)
- [x] A 3.9.0 world's timed item rows become Effects with the new rows, idempotently, and an old save's running rows still find their Effect. (`effectMigration.test.ts`, idempotence and `convertTimedRows` included)
- [x] No save field names the removed lists, shown by a search of the save types and envelope. (search of `src/types/gameplay.ts`, `saveFormat.ts` and `save.types.txt`: no hit. The `row: 'stat' \| 'trait'` ledger is the 3.9.0 read form)
- [x] Deleting a Body blanks the Effect rows that pick it; a duplicated Effect gets fresh row ids; presets write the new shape. (`BodiesSection.test.tsx`, `EffectManager.test.tsx`, `effectGroupTree.test.ts`, `EffectsAddMenu.test.tsx`)
- [x] Emberwatch's three Effects hold the new rows, and no world file in the repo holds the old ones. (`bundledEffects.test.ts` "stores its Effects in the shape the app reads", over every bundled world)
- [x] The world type decision record covers the change under format 15; Effects stays its signal. (`worldTypeSnapshot.test.ts`)
- [x] World-Editor-Effects, WorldFormat, help topics, the help code map and GLOSSARY.md follow; the wiki pages are re-embedded or named in Landed. (pages, `surfaceMap.ts` and GLOSSARY.md updated; no help topic named the tab. Vectors re-embedded with `npm run build:help-vectors`)
- [x] Frames of the Modifiers tab, `.scratch/frames/effect-modifiers.png` and `effect-modifiers-empty.png`, dark theme, one desktop width and 390px. (stored, with `-390` beside each)
- [x] New guards proved to bite. (17 mutations, each red on its own test)
- [x] A changelog fragment folds into the unreleased entries on Effects, including the one that names an Effect's Changes tab. (folded by the spec session on main, 24dc0f513 and 26af18e9b)
- [x] The final message states the world export-shape change. (stated)

For you: open an Effect with stat, trait and Body rows and check that the tab feels like the item and trait tabs.

## Landed

**Not verified**

- The changelog fold: a fragment always lands as its own entry and prepare refuses a direct edit. Ruled: the spec session folds it and fixes the "Changes tab" words on main.

**For you**

- Open an Effect with stat, trait and Body rows and check that the tab feels like the item and trait tabs. Frames: `.scratch/one-modifier-row-shape-01/frames/effect-modifiers.png`, `.scratch/one-modifier-row-shape-01/frames/effect-modifiers-empty.png`.
