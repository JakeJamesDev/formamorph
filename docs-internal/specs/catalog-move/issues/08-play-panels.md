# 08: Play Panels

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The folder sits beside the prompt text, and some panel strings also feed a prompt. A wrong split changes what the model reads, which only the byte-equal test shows.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the game components folder and the AI context components folder, except the prompt module, which stays English (Q15).

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. Guard on, lint 0 errors; namespace by render reach (51 files `game`, the rest `play`), listed below.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. `npx eslint src/components/game src/components/aiContext`: 0 errors; three old `exhaustive-deps` disables took their reason into the directive.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. JSX text (`ChoiceRows`), expression (`TraitsTab`), prop (`StatsActions`), handler (`LikePrompt` toast), plain module (`modifierText`), all-caps name (`glyphMap`), default value (`ReadmeModal`): each failed and named its line; each file restored byte for byte.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. Area and render-site tests: 4,722 run, no test edited except new guard rows.
- [x] The prompt request test stays green. `GameViewer.uiLanguage.test.tsx` green 6 of 6 runs alone; one run under a 421-file load counted 6 bodies against 7 (a request-count race, not a byte difference).
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner. Below.
- [x] The guide gains each pattern this area needed and did not find there. `src/i18n/README.md`: fixed-decimal numbers, a value that author text fills as a self-closing tag's child, a getter for an exported table another area reads, `as const` is no type, which rule a disable names, the `VENDORED` list.

For you: play one turn and open each side panel. Every label and message must read as before.

## Landed

**Strings moved:** 441 strings, 245 in `play` and 196 in `game` (the `game` count includes one whole sentence per kind where a sentence held another area's noun: 20 request-status sentences, 16 anatomy tips, 19 context-jump sentences, regen units).

**`game` files** (shown outside the play gate: Formaquestion, the Settings window, Enter World, the main menu): every file of `aiContext/`, `AllowanceRing`, `AttachmentThumbs`, `AudioPlayer`, `ExternalLinkDialog`, `MarkdownRenderer`, `modifiers/ChangeList`, `modifiers/modifierText`, `OptionStatRowList`, `PersonaPicker`, `PromptDiff`, `ReadmeModal`, `ReasoningBlock`, `RequestAnatomyView`, `ScriptImage`, `ScriptPromptLine`, `setupChoiceRow`, `SetupTraitList`, `SetupWorldOptions`, `statusGlyphs/*`, `ToolRoundsView`, `VramReadout`, `YouMark`, `ZoomImageButton`; and the plain modules `modifierCallouts`, `panelTabs`. The authoring tour's in-play pane renders `play` files inside the World Editor, whose gate awaits `play`.

**Tests edited:** none. The guard test gained rows for each new exemption and the `VENDORED` path.

**Guard exemptions added** (each with a test row in `eslint.literal-guard.test.ts`):
- `VENDORED` path list: `src/components/game/statusGlyphs/animate-ui/**` (Q1).
- Word patterns: CSS color, easing, filter and transform calls with numeric arguments; a duration's unit with its easing; SVG path data; an id prefix (`setup-option-`); one arbitrary property class.
- Attributes: `strokeLinecap`, `strokeLinejoin`, `overflow`. Layout props: `layout`, `wrap`. Object key: `glyph` (status glyph ids, whole guard).

**Default names moved:** none. The area writes no default name into stored data.

**Text that stayed English, with its owner:**
- `fixedEnglish`: the TTS sample phrase `Hello World` (Q2; work for the effort that adds voices of another language); `Formamorph AI` and `Kokoro 82M` (product names; ticket 05's brand word list holds `Formamorph` only); the Since Last Turn fallback name `an entity`, which goes to the AI with the action line.
- Request role names `system`/`user`/`assistant` (protocol values) and the slash commands `/choices test`, `/markdown test` (values).
- Ticket 21 (`src/lib/`): `MEMORY_FILTER_LABELS`, `CLEAR_PIN_LABEL`, `memorySentTip` (`memoryView.ts`; `MEMORY_FILTER_COUNT_LABELS` now has no reader, Q3); `REQUEST_LABELS`, `PROMPT_LABELS` (`promptGroups.ts`); `SOURCE_LABELS`, `CONTEXT_LABELS`, `CONTEXT_HINTS` (`requestAnatomy.ts`); `REGEN_UNIT_SHORT` (`regenUnits.ts`); `fmtGB` (`useVramStats.ts`, preformats with `toFixed`); `ADDRESS_CAP_REACHED` (`anonymousLikes.ts`).
- Ticket 20 (`src/lib/`): `formatTimeLeft` (`gameClock.ts`), `gateLine` (`traitGateLine.ts`), `entryLine` (`actionList.ts`).
- Ticket 09: the cascade's `because` fragment that `GameViewer` builds (`an item change`).

**Copy faults:**

| Key | Sentence | Fault |
|---|---|---|
| `play:memoryPanel.count.all_one` | `1 Total Memories` | Plural noun after one |
| `play:effects.copies_one` | `1 copies` | Plural noun after one (shown only from two today) |
| `play:inventory.ownerLabel`, `play:effects.ownerLabel`, `play:panels.ownerStats` | `{{name}} inventory` | No possessive |
| `game:aiContext.noMatches`, `game:vramReadout.usageUnknown` | `no matches`, `usage N/A` | Lowercase label |
| `play:sceneImage.hideTags`, `.reroll`, `.drawTags`, `.drawAgain` | `Hide tags` | Button labels not title case |
| `game:vramReadout.helperNotRunning` | `…Start it with npm run vram-helper.` | Developer command in player text |
| `play:panels.viewingTurn` | `Viewing turn 3 of 9 — history` | Em dash aside |
| `game:aiContext.maxOutputTip` | `Max Output · max_tokens: 4096` | The wire value stays a bare number |

**Not verified:** none of the criteria.

**For you:**
- Play one turn and open each side panel. Every label and message must read as before.
- A number of 1,000 or more now groups (`1,000`, not `1000`) in the panels' counts, the VRAM readout and the request line.
