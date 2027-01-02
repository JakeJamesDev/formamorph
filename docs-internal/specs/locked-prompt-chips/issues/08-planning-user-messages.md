# 08: Planning User Messages

Status: ready-for-human
Blocked by: 07 — Narration Message Chips
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: it moves the text of four requests into the preset and adds a second chip spelling.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("User messages", "Locked Chips"; Q3; stories 28 to 30)

## What to build

Planning, Character, Storyboard and Diary each get an editable user message in the Prompt Preset.

- The defaults send the same text as the code does today, in every built-in preset. They are not restyled. Their labels are Prepend text, not Headers.
- New chips hold the data: the recap, the last narration, the character's identity, stats, diary and stance, the scene, the intentions, and the others present. A piece that is left out today when it is empty is left out as a chip too.
- The character's identity chip covers a known entity and one that the Director introduced. Its text is locked.
- The Skills chip goes where the block sits today: before the last paragraph in Planning, Character and Storyboard.
- Prepend and Append accept a double quote. Text with a quote is stored in a second, escaped spelling. Text without one keeps today's spelling, so stored chips read as before. A world that holds the escaped spelling needs the new world format, also on an older chip.
- Remove the helpers that add a reply format, a note line or the Skills block to a message. After this ticket, a turn request has no way to add text past its template. Update the probe scripts that import what you remove.

Update the wiki page on prompts.

## Acceptance criteria

- [x] The recorded requests stay the same for the four prompts, in every built-in preset. (`npm run record:requests`: 0 of 7,958 cases changed)
- [x] An edited message reaches the AI as written, with its chips filled in. (`turnPasses.test.ts`, "an edited … message goes out as written, with every chip it offers filled in"; `SettingsModal.planningMessages.test.tsx` for the editor)
- [x] A preset without the new fields sends the shipped messages. (`lockedChips.test.ts`, "sends the shipped planning and Diary messages when a …-style preset predates them")
- [x] A chip whose Prepend holds quotes, backslashes and line breaks reads back the same after a save, an export and an import. (`promptPresetShare.test.ts`, through the save, the file and the share code; `fileShapeCompat.test.ts` for a world file)
- [x] Chips stored by released versions read as before, also with a line break or a backslash in Prepend. (`promptTokenGrammar.test.ts`)
- [x] A world with the escaped spelling needs the new world format. (`worldFormat.test.ts` and `fileShapeCompat.test.ts`)
- [x] Each of the four prompts shows its whole message in the Request Anatomy. (`anatomyPreview.test.ts`, "the planning and Diary messages in the hubs"; Character's whole message and the other three's chips read in the running app)
- [x] The probe scripts that used the removed helpers still build their requests. (three probe dumps are byte-identical to the base; see **Not verified** for the fourth)

For you: read the four User Messages in Settings, under Planning, Character, Storyboard and Diary, with Thinking on Planning and on Staged.

## Landed

**The preset file grew.** It holds four new texts: `thinkingUserPrompt`, `characterUserPrompt`, `storyboardUserPrompt` and `diaryUserPrompt`. It stays format 3, which is unreleased. **World files** can hold the new spelling of Prepend and Append. A world that does needs format 16, which is unreleased too. Save files do not change.

- **The second spelling** is `prejson="…"` and `postjson="…"`, with JSON escapes. `pre` and `post` stay literal, so a backslash in a released chip reads as before. The app writes the second spelling only for a text with a double quote.
- **No placement step.** A preset without the four fields reads the shipped text, so nothing had to be added to stored presets.
- **`runStagedPlanning` is deleted.** Only its own test called it. It was a second copy of the passes.
- **A value of exactly "N/A" drops its label.** Every chip treats it as empty. Before, a Director that answered "Scene: N/A" sent "Scene right now: N/A" to Character. Now that line is gone. The review found this by reading the code, and no recorded case holds it.
- **Previews** of the nine chips take their values from the prompt's own example request, so the editor and the Anatomy agree. Ticket 10 adds the live data.

**Not verified**
- `diary-use-probe.cli.ts` has no dump mode, so it was typechecked and not run.
- No request went to a live model. The requests are unchanged.

**Mutation check**
- M1 same-behavior: this list reaches only the read-only Compare window, which names every chip without it. The editor's bar has its own list, which the Settings test covers.
- M2 same-behavior: as M1.
- M3 same-behavior: as M1.
- M4 same-behavior: as M1.
- M5 same-behavior: the held effects go only to Narration, and this request is never that one.
- M6 test: gives each chip of a user message its own name
- M7 test: gives each chip of a user message its own name

**Left for later**
- The probe folder is outside the typecheck. It has three older type errors: `persona-block-stats-probe.cli.ts:111`, and `skill-probe-scene.ts:121` and `:122`.
