# 09: Game View

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The ticket has a For-you line and touches the file that builds prompt text. A string moved from a prompt changes model output with every gate green except the byte-equal test.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the game view file.

This file builds text for the player and text for the AI side by side. Sort every string into one of the two before the move, and list the prompt-side strings in the report.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. `play.gameView.*`; the game view renders only behind the `play` gate in `App.tsx`.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. `eslint` on the four changed sources: 0 errors; the four old `exhaustive-deps` disables gained reasons.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. Module constant, handler (`toast.info`), prop (`placeholder`), JSX expression, JSX text: five errors, each naming its string; file restored byte-equal.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. Review gates green (node project, 45 s); prepare's affected-test gate runs the rest and blocks the landing on red.
- [x] The prompt request test stays green. `GameViewer.uiLanguage.test.tsx`, in prepare's affected-test gate.
- [x] The report lists each string that stayed a fixed English prompt copy, with the reason. None: see below.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. Two rows in "Pass a value": optional parts joined in one line, and a `toFixed(0)` percent.

For you: play three turns, with one error (stop the endpoint). Narration, choices, status lines and error messages must read as before.

## Landed

**Strings moved:** 139 keys in `play.gameView` (the game view's labels, tips, toasts, log lines, turn errors, the context window popover, the AI Context dialog, the story export dialog) and 5 in `game.setupTraits` (one cascade sentence per reason kind). The export dialog's Cancel reads `shared.buttons.cancel`.

**Prompt-side sort:** no string of `GameViewer.tsx` reaches an AI request. Prompts are built in `GamePrompts.ts` and the turn pipeline. The file's module-scope strings (mobile tab labels, turn error messages, pass ids, the `<DICTIONARY>` token) are UI or ids. So no string stayed a fixed English prompt copy.

**Log trace (spec session's condition):** the log and system lines now read the catalog when written, so a save keeps the language it was written in. Every reader of `logEntries`: the Logs panel (`GamePanels.tsx`), the save snapshot and its load (`GameplayContext.tsx`), and the game view's scroll effect. No prompt, recap, memory or help builder reads them; Formaquestion's player view reads named fields only and says "no history, choices, log".

**Edits outside the owned file** (rulings Q1 and its follow-up):
- `SetupTraitList.tsx` (ticket 08): `TraitCascade.because` is a `CascadeReason`, a name or a kind (item change, world change, persona change, World Option change, script), with one whole sentence per kind. The type and its `cascadeReason` helper live in the new `src/lib/cascadeReason.ts`, which holds no text.
- `scriptLandingBetweenTurns.ts` (ticket 19): passes the `script` kind.
- `EnterWorldFlow.tsx` (ticket 12): its three call sites pass kinds; no other text moved.

**Tests edited** (shape only, same values, no assertion changed): `SetupTraitList.test.tsx`, `TraitsTab.test.tsx`, `EnterWorldWorkspace.test.tsx` (two places). Each passed a cascade reason as a string; each now passes `{ kind: 'name', name }`.

**Guard exemptions added:** none to the lists. Reasoned disables for ids: the `<DICTIONARY>` token, the scripted pass ids, the profile id default (two), a panel tab id, a weather id, a thinking-mode value, two run-timing defaults, the dev route's story-card tab ids, the highlight mode ids, and one block of search chunk keys.

**Default names moved:** none written to stored data. The AI Context export's fallback file name (`world`) moved to the catalog (ruling of 05/07).

**Text that stayed English, with its owner:**
- `fixedEnglish`: `Health` in `adjustStatByName` (a stat lookup key); `scene` in the scene image's file name (a path segment).
- Thrown developer errors: `The Tool's script could not start`, `Nothing to draw for this scene.` (the toast headline around the second moved).
- Data shown as is: an unknown prompt token in the AI Context reason popover; the reveal test profile names in the slash command toasts; the `≈ ` symbol before a meaning-matched dictionary chip.
- A partial stat regen that throws writes the raw error message to the log (`addSystemLogEntry((error as Error).message)`), as before: developer text.

**Copy faults:**

| Key | Sentence | Fault |
|---|---|---|
| `play:gameView.aiContext.matchedIn.*` | `Matched “x” in location nearby (summary).` | A noun phrase filled into a sentence (ruling Q2) |
| `play:gameView.aiContext.matchedIn.location*` | `location here` | Noun with no article |
| `play:gameView.aiContext.expandAll`, `.collapseAll`, `.currentContextOnly`, `.memorySummary` | `Expand all` | Labels not title case |
| `play:gameView.storyExport.title`, `.plainText` | `Export story` | Labels not title case |
| `play:gameView.contextWindow.reservedOutput`, `.turnsKept`, `.heading` | `Reserved output:` | Labels not title case |
| `play:gameView.contextWindow.tokens`, `.heading` | `1,024 tok (12%)` | Abbreviation `tok` |
| `play:gameView.aiContext.unnamed` | `unnamed` | Lowercase fallback name |
| `play:gameView.log.sceneTagsFailed`, `.sceneImageFailed`, `.unequippedNoFit`, `.rewoundToTurn` | `Scene image failed` | No closing period, unlike the other log lines |
| `play:gameView.aiContext.turnOfAction` | `Turn 2 of 5 — "look around"` | Em dash aside; straight quotes |
| `play:gameView.turnError.notFound`, `.badRequest` | `Request failed (404). …` | Status code in player text |

**Not verified:**
- The For-you play-through below.

**For you:**
- Play three turns, with one error (stop the endpoint). Narration, choices, status lines and error messages must read as before.
- Open the AI Context dialog on a turn with dictionary matches and click a match: the reason popover must read as before.
