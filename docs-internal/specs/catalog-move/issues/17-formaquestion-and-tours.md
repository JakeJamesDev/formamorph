# 17: Formaquestion And Tours

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the Formaquestion and authoring tour component folders, and the Formaquestion, authoring tour and docs library folders.

The bundled guide and help topics stay English (Q15), and so does text that search matches against them. The window chrome, the buttons and the tour controls move. Report where the line between chrome and content was not clear.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. (Guard line on and clean; `help`, except 11 files the import trace reaches outside the help gates, which write `game.formaquestion` / `game.modelDownloadBar` per ruling Q-A. A script matched all 520 removed literals against the catalogs.)
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. (Changed-file lint gate green; unused-directive reporting on.)
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. (Linted as stdin copies, no file changed: JSX text `TourBar.tsx:13`, expression `GuideParts.tsx:200`, prop `ScrollArrow.tsx:19`, handler `useMascotPublish.tsx:51`, plain module `helpSpeaker.ts:65`, all-caps constant `formaquestionTabs.ts:8` (`no-restricted-syntax`), tour step `steps.ts:306`.)
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. (Area run: 143 files, 2,467 tests, 56 s; review gates' affected node tests green; list below.)
- [x] The prompt request test stays green. (`GameViewer.uiLanguage.test.tsx`, 3 of 3; it does not see the mascot layer names.)
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. (README: the Q-A trace rule replaces the plain-module sentence; Formaquestion as a known case; three rows: a default object built per UI Language, a registry with a fixed English title and a `heading()`, example content read at the click; `PROMPT_COPY` holds the help prompt modules.)

For you: open Formaquestion, search once, and start the authoring tour. The window and the tour controls must read as before.

## Landed

**Strings moved:** 567 catalog strings. 504 in `help` (settings copy about 200, tour steps 62, Use Example values 22, In Game pane about 35, window, chat, guide and menu the rest). 63 in `game`: `game.formaquestion` 60 (stage and fallback lines, chip labels, card and preset messages, default layer names) and `game.modelDownloadBar` 3.

**Namespace trace (ruling Q-A):** an import walk from `src/main.tsx` that stops at the Formaquestion gate in `App.tsx`, at `WorldEditor.tsx` and at dev-only files reaches 54 owned files. Of those, 11 hold player text and write `game`: `ModelDownloadBar` (Settings, road), `helpSpeaker` (the game view's `ReasoningBlock`), `helpChips` and `helpPresets` (the shell's `supporterMascots` → `useHelpSettings`), `mascot`, `mascotPresets`, `supporterMascot` (same path), `mascotCard`, `mascotCardFile`, `mascotRigEdits` (`MenuScreens` → `mascotDownload`). Every file that reads `help` is absent from that walk.

**Rulings applied (spec session):**
- Q-B: each tour step keeps `title: fixedEnglish(…)` for the surface labels and the help prompt, and gains `heading()` and `body()`; `steps.labels.test.ts` pins `heading()` to `title`. Use Example reads names and descriptions from the catalog at the click. No world shape change.
- Q-C: `defaultMascotRig()` builds the rig in the UI Language, one copy per language; ids, picks and `voice` (`fixedEnglish`) stay. New case in `helpSession.face.test.ts`: under the test language, `set_face` offers the catalog names and a reply maps back to `happy`. No Formaquestion request test pins bytes across UI Languages, so no test needed an exception.
- Q-D: `Morphie` stays a proper name; `Default` shows from the catalog and the import clash check compares the catalog text.
- Q-E: the guide search words and the `(Part N)` suffix stay English with reasoned disables.

**Export shape:** no change. A stored or exported mascot holds the default layer names of the UI Language at its creation; a tour world holds the Use Example text of the language at the click.

**Visible change:** numbers in moved sentences take the region's format at 1,000 and above (Q2): the model download size, the AI Context question count, the tour step count, "Thought for Ns".

**Tests edited:**
- 27 test files and `src/test/helpFixtures.ts`: `DEFAULT_MASCOT_RIG` became `defaultMascotRig()` (Q-C). Rename only; no assertion changed.
- `supporterMascot.test.ts`: the imported fallback constant became the literal `'Supporter Mascot'` (ticket 04 ruling).
- `eslint.literal-guard.test.ts`: `Formaquestion` joins the brand-name row; two rows for the new path exemptions (`helpPrompt.ts`, `worldIndex.ts`).
- `formaquestionSettingsTabs.test.ts`: new pin cases for the settings tabs, the window tabs and the Open Wiki title.
- New: `steps.labels.test.ts`, `worldKindLabels.test.ts`, one case in `helpSession.face.test.ts`.

**Guard exemptions added:**
- `PROMPT_COPY` gains `HELP_PROMPT_COPY`, 16 prompt modules of `src/lib/formaquestion` (prompts, riders, tool descriptions and tool results the model reads; ruling 19).
- `NOT_WORDS`: `Formaquestion` alone, as a product name.
- Block disables with reasons: `surfaceMap.ts` (surface, wiki page and anchor ids), `docsIndex.ts` search words and patterns (Q15), `helpChips.ts` tokens, `EdgeTab` shapes, `FormaquestionToolsTab` settings keys, the dev-only `PromptCompareDialog` sample in `Formaquestion.tsx`.
- Per-line reasoned disables for ids, keys, CSS and media queries across about 25 files; `docsChecks.ts` per line (docs check messages the coverage test prints).

**Default names moved (Q8):** `New Layer`, the card fallback `Mascot`, `Supporter Mascot`, the numbered mascot name (`{{name}} {{n}}`), the preset copy (`{{name}} (copy)`), the numbered preset (`{{name}} ({{n}})`), the default layer names, the Use Example values. The `{{n}}` of the numbered names and the overlay index stay bare placeholders: they are ids, not quantities.

**Other tickets' files:** `src/components/FirstRunStep.tsx` (05) and `src/components/road/StoryCard.tsx` (12): only the read of the default rig changed to `defaultMascotRig()`.

**Copy faults:**
- `help.inGame.playersNeverSee` / `aiNeverReads`: "Players never see the {{field}}": the step's title is spliced in as a noun after "the", in title case.
- `help.settings.aiContext.switchOn` / `switchOff`: "{{label}} on": a label joined to a fragment.
- `help.settings.aiContext.labeled`: "{{label}}:": AI Context lines are label + colon + value fragments throughout; `noIntent` "none, so the full request was sent", `none`, `sent`, `noRanking` are lowercase fragments.
- `help.mascotPublish.tooLarge`: "{{refusal}} Compress the layers, then publish again.": a caller's sentence joined in front.
- `help.settings.mascot.removeLayer` / `removeOverlay`: "Remove layer": sentence case beside the title-case "Add Layer".
- `help.settings.mascot.locked.label`: "(Locked)": code joins it after the name with a space.
- `help.settings.mascot.deleteBody`, `help.prompts.resetBody` / `deleteBody`: straight double quotes around the name; `help.settings.wikiConfirm.description` uses curly quotes.
- `help.settings.mascot.preview.info` ("Mask's"), `help.settings.tools.unsupported` ("won't"): straight apostrophes beside curly ones elsewhere.
- `help.settings.mascot.off`: the tab name "General" is written again inside the sentence and can drift from `help.settings.tabs.general`.
- `help.inGame.sampleHit`: "You ask about the {{keyword}}.": the author's keyword after a fixed article.

**Text that stayed English, with its owner:**
- Model text (Q7, ruling 19): the 16 prompt modules, `entityName` fallback `Entry` in `worldIndex.ts` (also shown as a source name), the trace's tool rounds.
- Guide content (Q15): the guide search words, `(Part N)`, `SECTION_CUT_MARKER`, the `# Changelog` fallback title.
- `src/lib/formaquestion/intents.ts` intent ids (`Chat`, `Help`, `Code`, `World`, `Create`): the model writes them back, and AI Context shows them ("Sorted as"). Ticket 06: `src/components/modals/ToolsTab.tsx` shows them as labels.
- Tickets 19–21: `SCRIPT_TIMING_LABEL` (`src/lib/scripts`) in the Insert menu; `publishLimitRefusal` (`src/lib/publishLimits`) in the mascot size refusal; `PRESET_SCRIPT_TOOL_WARNING` (ticket 19 changes the read in `FormaquestionPromptsTab.tsx`).
- Ticket 25: marks with no letters joined in code: `{kind} › {name}` (AskParts tip), `{worldKind} · {name}` and `{page} › {label}` (AI Context lists, which show the raw kind id), ` · ` in the Search block.

**Not verified**
- The live window, the mascot tab and the tour in the preview: not driven; the tests, the guard and the trace stand in.

**For you**
- Open Formaquestion, search once, and start the authoring tour. The window and the tour controls must read as before.
- In the Mascot tab, duplicate Morphie: the copy's layers read Wave, Rest, Happy… as before.
