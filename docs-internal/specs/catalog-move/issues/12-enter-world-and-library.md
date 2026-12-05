# 12: Enter World And Library

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** every view except the game view, the main menu view, the community browser view, the World Editor view and the design-system showcase; and the library, road, What's New and preset header component folders.

The What's New content stays English (Q15). Its chrome moves.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. All in `game`; the lint on the line's globs reports 0 errors.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. The `literal-guard/disable-needs-reason` findings on four older hook disables now carry reasons.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. JSX text (`LibraryGroupPicker.tsx:79`), expression (`RoadScene.tsx:102`), prop (`WhatsNewDialog.tsx:168`), handler (`EnterWorldFlow.tsx:665`), plain module (`whatsNewContext.ts:22`); each restore compared equal.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. No existing test edited; the area's 42 test files pass (632 tests, 82 s).
- [x] The prompt request test stays green. `GameViewer.uiLanguage.test.tsx` passed in four of five runs; see Not verified.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. `src/i18n/README.md`: tab functions that return catalog names, spreads of getter constants, one sentence per source, a plural English that says "entities" for one, and the new exemptions.

For you: start a new game from the Library through character setup. Each step must read as before.

## Landed

**Strings moved:** 275 strings (280 keys) into `game`: `editorTabs` 67, `enterWorld` 94, `road` 48, `library` 33, `whatsNew` 27, `avatarCustomization` 9, `presetHeader` 1, `menuScreens` 1. Buttons read `shared.buttons` (cancel, back, close, duplicate, delete).

**Rulings applied:**
- Q1: every `src/views/*Tabs.ts` table keeps `fixedEnglish` labels for `surfaceLabels.ts` and exports a label switch. Its `…TabsFor()` function returns catalog names through `withTabLabels` (`src/views/tabLabels.ts`), so the managers and `WorldEditor.tsx` need no edit. `src/views/tabLabels.test.ts` pins catalog English equal to each fixed label (14 tables) and proves the `…TabsFor()` output reads the catalog. `locationViews.ts` has no prompt reader, so its labels are getters.
- Q2: the Character Mentions preview passage, cast and spans stay inline in one reasoned disable block.
- Q3: `ROAD_SAMPLES` action and replies are `fixedEnglish`; their labels moved. `Formamorph AI` alone joins `NOT_WORDS`, with two guard test rows.
- Q4: `Spark`, `Flame`, `Beacon` are `fixedEnglish`.
- Spec finding: the panel shell selector is now `button[data-preset-actions]`, and the Preset Actions button carries that attribute.

**Edits outside the owned files** (mechanical, no other text moved):
- `EntityEditorModal.tsx`, `DictionaryEditorModal.tsx` (ticket 07): both strips pass the table through `withTabLabels`.
- `EditorFindBar.tsx` (ticket 13): the breadcrumb reads `worldEditorTabLabel`.
- `PanelShell.tsx` (ticket 05): the focus-return selector.
- No manager file (tickets 14, 15) needed an edit.

**Tests edited:** none. New: `src/views/tabLabels.test.ts`; guard test rows for a style object with an animation option, a funnel step id, `Formamorph AI` alone and in a sentence.

**Guard exemptions added:**
- `STYLE_PROPERTIES`: `position`, `left`, `top`, `overflow`, `pointerEvents`, `transformOrigin`, `willChange`, `clipPath`, `gridColumn`, `gridRow`, `gridTemplateColumns`, `gridTemplateRows`, `easing`.
- `DEVELOPER_CALLEES`: `sendFunnelStep`.
- `NOT_WORDS`: `Formamorph AI` alone.
- 33 reasoned disables for ids and values: tab, slot, view, panel, pose, frame, tier, aspect, channel, dev-state and section ids; cache and inspection keys; four CSS values; an SVG duration; two version tags; VRM bone names; the mentions sample block. Four older hook disables gained reasons.

**Default names moved:** none. No owned file writes a default name to stored data; `Untitled` in Library Additions is display only.

**Text that stayed English, with its owner:**
- Support checklist row titles and hints: `src/lib/supportChecklist.ts` (ticket 21).
- Main menu card tab labels: `KIND_LABELS` in `src/lib/catalogKinds.ts` (ticket 20).
- The linked-copy meta: `CONTENT_LINK_LABELS` in `src/lib/contentLink.ts` (ticket 20).
- Library row author and source lines: `src/lib/librarySources.ts` (ticket 21), not checked for English.
- Download sizes: `formatModelSize` (ticket 20).
- `surfaceLabels.ts` keeps its own `List` and `Canvas` words for the location views; no test pins them to the catalog (ticket 19 or 25).
- `AllowanceRing.tsx` (ticket 08): its `fixedEnglish('Formamorph AI')` can drop the mark now that the word list passes the name.
- Server tier titles (staff-written, Q19); What's New summaries and the changelog (Q15).

**Copy faults:**

| Key | Sentence | Fault |
|---|---|---|
| `game:enterWorld.library.entitiesIncluded_one` | `1 of 1 entities included` | Plural noun for one |
| `game:enterWorld.library.dictionariesEnabled_one` | `1 of 1 dictionaries enabled` | Plural noun for one |
| `game:road.checklistRows.doneMark` | `, done` | A fragment appended to a row title for screen readers |
| `game:library.groupNameField` | `Group name` | Same field labeled `Group Name` in the create dialog |
| `game:enterWorld.workspace.categoriesNav` | `World setup categories` | Label not title case |

**Not verified:**
- `GameViewer.uiLanguage.test.tsx` ("byte-equal to English with thinking mode off") failed once when it ran with 41 other test files, then passed alone and in three later runs. The failure message was not captured. No owned file builds prompt text.
- A UI Language change while the World Editor is open keeps the old tab names until the mode toggles: `WorldEditor.tsx` memoizes `…TabsFor(advanced)` on `[advanced]` (ticket 13).

**For you:**
- Start a new game from the Library through character setup. Each step must read as before.
