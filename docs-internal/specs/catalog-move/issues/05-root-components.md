# 05: Root Components

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** every file directly in the components folder, not in a subfolder, except the files ticket 04 owns.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. — Guard run over every file of line 05: 0 findings. The 7 files the site imports read `shared` (spec ruling 1); `site/bundleBoundary.test.ts` green.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. — `on: true`; changed-file lint gate PASS; the guard's `disable-needs-reason` rule is on for the line.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. — In-memory edits of real files through the repo config (`.scratch/bite.mjs`): JSX text (`AvatarEmptyState`), expression (`TagsField`), prop (`TagHistoryButtons`), handler (`EditorRow`), plain module (`treeCollapse.ts`), default value (`KeywordChips`) each fail with file, line and string. No file on disk changed.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. — Affected-tests gate PASS; edited tests listed below; one exemption removed, none added.
- [x] The prompt request test stays green. — `GameViewer.uiLanguage.test.tsx` 3/3 green after the `AiSetupGate` fix below.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner. — Below.
- [x] The guide gains each pattern this area needed and did not find there. — `src/i18n/README.md`, listed below.

For you: open the error details dialog and the AI setup gate. Both must read as before.

## Landed

**Not verified**

- Nothing left unticked.

**For you**

- For you: open the error details dialog and the AI setup gate. Both must read as before.
- Open Settings → Display → Preview theme…: the lorem ipsum stays as it was, the labels and two mixed sample lines read as before.

**Report**

- **Strings moved:** 467 keys: 424 in `game`, 43 in `shared`. One group per component (`aiSetupGate`, `themePreview`, `revealAnimation`, …), plus `listEditor.*` and `emptyList.*` for the caller-noun sentences. `shared.buttons` serves Close, Cancel and Back.
- **Namespaces (ruling 1):** `EmailMarkerNotice`, `PatreonSection`, `RoleBadge`, `SupporterBadge`, `SupportersWall`, `UserAvatar`, `WorldDetails` write `shared`; every other file writes `game`.
- **API changes:** `CollapseAllButton` and `ListCollapse` take `CollapseNoun`; `ListEditorAdapter.noun` takes `ListNoun`; `EmptyListHint` takes `EmptyListNoun` plus `grouped` (ruling 5). `SUPPORTERS_THANKS` → `supportersThanks()`. `EditorRow`, `KeywordChips`, `TagsField`, `MobileControlsDrawer` read their default labels from the catalog when the caller passes none.
- **Behavior fix found by the prompt request test:** `AiSetupGate` effects that build toasts and errors read `i18n.t`, not `t`. With `t` in their dependencies they ran on extra renders and moved a capability probe, which broke the byte-equal request test. Bisected to this file; proven green on Base and red with the `t` dependencies.
- **Tests edited, with reason:**
  - `eslint.literal-guard.test.ts`: rows for the brand-name pattern (passes alone; fails in a sentence, in a longer label, and for `Metal`/`CPU`) and the `getData` callee.
  - `src/test/helpLineScan.test.ts` and `src/test/helpLineScan.ts`: the World Editor help-cap scan reads a `t(($) => …)` selector from the English catalog and follows a local function's returns. Without it, every moved `Hint` read as "can't be read". New rows; both new paths mutation-tested (each mutant turns its rows red).
  - `src/managers/editorHelpCap.test.ts`: gains the catalog reader. Its `CodeRenameOffer.tsx` exemption is removed: the scan now reads that line, so the exemption excused nothing and the test got stricter.
- **Guard exemptions added:** `NOT_WORDS` `^(Formamorph|Patreon|CUDA|Vulkan)$`, a name alone; callee `getData` (a DataTransfer format); `DEV_ONLY` `src/components/ViewportReadout.tsx` (ruling 4). Reasoned disables for non-text values: SVG paths and ids, CSS values and selectors, class and theme names, union-typed defaults, a tab id, the changelog's version tag, lorem ipsum blocks (ruling 2). `fixedEnglish` on `GenerateImageButton`'s `library`/`entity` path segments (ruling 3) and on "Component stack:" in the copied Error Details text.
- **Default names moved:** none. The area writes no default name into stored data.
- **Edits in other tickets' files:**
  - Ticket 14/15 (`src/managers/`): `BodiesSection`, `EntityTree`, `TraitTree`, `useWorldStatsAdapter`, `useWorldEffectsAdapter`, `LibraryPlaceholdersEditor` pass kinds; no other text moved. `editorHelpCap.test.ts` as above.
  - Ticket 07: `CreditsDialog.tsx` calls `supportersThanks()`. `DictionaryEditorModal.tsx` passes the `entries` kind in place of 07's translated `entriesNoun`, and the key `game.dictionaryEditor.entriesNoun` left the catalog. Session 07 was told before each edit.
  - The help-cap scan: ticket 07 landed its catalog reader first; this ticket keeps 07's and adds only the call-following (`returnsOf`).
  - Ticket 23: `site/pages/SupportersPage.tsx` calls `supportersThanks()`.
- **Copy faults:**
  - `game:listEditor.collapseAll.bodies` / `expandAll.bodies` `Collapse all Bodies`, and `collapseAll.effects`, `expandAll.effects`, `noMatch.effects` (`No Effects match “…”.`): a capitalized noun inside a sentence.
  - `game:aiSetupGate.descriptionLoadingUnnamed` `your model is loading into your GPU…`: starts lowercase.
  - `game:themePreview.notSaved`: `{{theme}}` gets the raw id (`light`, `dark`).
  - `game:revealAnimation.narration.title` `Narration reveal` vs `answer.title` `Answer Reveal`: case differs.
  - `game:fontTune.boldWeightHint`: holds a literal `100`.
  - `game:rootCrash.blocked` `{{block}}, so your unsaved edits will be lost. …`: `block` is a clause from `src/lib/unsavedWorld.ts` (ticket 21), so the sentence is joined across modules.
  - `game:localModelStatus.engineDevice`, `deviceNames`, `deviceOrigin`, `vramFreeAtLoad`: the device readout is a label plus wrap keys, not one sentence; whole lines would need eight keys for three optional parts.
  - `game:keywordChips.splitLabel_one` `… into 1 keyword`: a new singular form the old text never had; a split always has two or more parts, so no player sees it.
- **Text that stayed English, with its owner:**
  - Ticket 20: `VRAM_TIERS` labels and `formatModelSize` (`localModels`); `itemIcons` group and icon names; `useTierName`.
  - Ticket 21: `narrationRevealConfig` direction, scale-mode and easing labels; `fmtGB` (`useVramStats`) returns a preformatted string, so GB values skip the region's format; `ROLE_LABELS` (`roles`); `supporterTenure`, `supporterTenureTip`; `tutorials` `primaryLabel`; `unsavedWorld` block reasons.
  - Ticket 22: `FONT_OPTIONS` labels.
  - This ticket, by design: `StatusPill` status codes (every user is a staff screen, Q9); lorem ipsum (ruling 2); `revealAnimation.distance`/`startScale` and `fontTune.letterSpacingValue` take `toFixed` strings, because `{{x, number}}` would change the English (`0.50` → `0.5`).
- **Known risk for other tickets:** `PanelShell.tsx` returns focus through selectors that match the English aria-labels "Edit full screen", "View full screen" and "Preset Actions". Once their owners move those labels, the selectors stop matching under another language. They should match a data attribute.
- **Guide additions:** a file the site imports writes `shared`; a component's default label drops its parameter default and reads its namespace; a component that names a caller's list takes a kind union; markup or a link inside a sentence via `<Trans>` and a slot component; `useTranslation(['game', 'shared'])`; a label table of selector functions; brand names pass only alone; lorem ipsum disable/enable blocks, and mixed lines move; `fixedEnglish` for a stored path segment; `getData` callee; effects read `i18n.t`, never `t` in dependencies.
