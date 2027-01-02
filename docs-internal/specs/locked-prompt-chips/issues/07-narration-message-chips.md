# 07: Narration Message Chips

Status: ready-for-human
Blocked by: 05 — Effects and Slots Note Chips
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: it changes how the narration request is built in every thinking mode.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Narration message"; Q11 to Q13, Q24, Q25 and Q33; stories 19 to 27)

## What to build

The author sees and controls all that the app adds to the narration message.

Screen 4 of the [mock](../mock.html) shows the approved look. The app calls the Actions field **Since Last Turn Message**.

**New message fields,** on Narration's Messages page with Direction, Actions and Effects:
- **Skills** holds the Skills chip.
- **Inline Plan** is plain text. It shows while Thinking is Inline. Clearing it sends no plan.
- **Turn Plan** holds the Turn Plan chip, with its introduction as Prepend. It shows while Thinking is Planning or Staged. With no plan, nothing is sent.
- A hidden field keeps its text.

**Chips in the fields that exist:**
- Actions holds the Listed Actions chip, and Effects holds the Held Effects chip, each under the author's line.
- A field is sent only when the turn has actions or effects to list. An empty field sends nothing.

**Rules:**
- The order stays: user message, Direction, Actions, Effects, Skills, Inline Plan, Turn Plan.
- The Skills and Turn Plan chips are also offered in the user message. A user message that holds one is sent in every thinking mode.
- A mode that skips the user message still sends Skills, Inline Plan and Turn Plan.
- The editor says which messages the current thinking mode skips. It doesn't say so for a user message that is sent because it holds one of the two chips.
- The Director message and the Skill Updates system prompt get the Skills chip too. The prompt decides which form of the list it shows.
- The notice from ticket 04, when it has landed, also covers a missing Skills chip in Skill Updates. If it hasn't, tell the spec session.
- Add a placement step. Listed Actions and Held Effects go under the author's line, or alone in an empty field.

Update the wiki pages on prompts and thinking.

## Acceptance criteria

- [x] The recorded requests stay the same for every built-in preset and thinking mode. (`npm run record:requests`: 0 of 7,958 cases changed)
- [x] A custom preset from before this ticket builds the same requests, also with a blank Actions or Effects message. (same recording, whose `custom …` cases hold presets without these fields; `lockedChips.test.ts`, "puts a list under the author’s line, and alone in a blank message")
- [x] Clearing Actions, Effects, Skills, Inline Plan or Turn Plan removes that text from the request in every mode. (`turnPasses.test.ts`, "a cleared … sends none of its text, and no gap, in every mode", with an empty and a whitespace-only field)
- [x] With the Turn Plan chip in the user message and its field cleared, Planning and Staged send the plan once. (`turnPasses.test.ts`, "the turnPlan chip in the user message sends that message and its data once in each mode")
- [x] The same holds for the Skills chip in Inline, Planning and Staged. (same test, for `skills`, in all four modes)
- [x] Inline Plan shows only in Inline, and Turn Plan only in Planning and Staged. Changing the mode and back keeps their text. (`SettingsModal.narrationMessages.test.tsx`, two tests)
- [x] The editor names the skipped messages in each mode, and the named ones are the ones missing from the request. (the notes: `SettingsModal.narrationMessages.test.tsx`, by field; the request: `turnPasses.test.ts`, "follow in their fixed order" and "the message skips named for …")
- [x] Each new chip shows in the Request Anatomy, and no run there is called a thinking instruction unless it is one. (`anatomyPreview.test.ts` and `turnPasses.test.ts`, both reject the `mode-directive` label; frames of Settings in both themes, 1280 and 390 wide)

For you: read the new fields in Settings, under Narration, with Thinking on Inline and on Planning.

## Landed

**The preset file grew.** It holds three new texts: `skillsMessagePrompt`, `inlinePlanPrompt` and `turnPlanPrompt`. The Listed Actions, Held Effects, Skills and Turn Plan chips are in its texts too. It stays format 3, which is unreleased. World and save files do not change.

Placement is step 3 in `src/lib/lockedChips.ts`. `modeSkipsMessage` in `src/lib/narrationMessages.ts` decides which messages a mode skips, for the request, the action box and the notes in Settings.

- **A chip's empty value removes its Prepend too.** The Director's Skills chip can be empty, so the blank line before it is in its Prepend.
- **Since Last Turn without its chip** counts as not told. After the send, its rows say **Only You**, and an empty action box can't send. The review found this.
- **The example Skill shows in more hubs.** Each hub whose request carries Skills now draws it: Narration, Director, Planning, Character and Storyboard. Before, only Skill Updates did, so the test that said so is replaced.
- **Settings#output is at its size limit.** The section is 5,996 of 6,000 characters. The docs index splits a longer one, so the Thinking table lost a few words.
- **For ticket 10:** the Skills, Listed Actions, Held Effects and Turn Plan previews take their values from `SAMPLE_TURN` and `skillsPreviewValue`.

**Not verified**

- In a running game, the previews of the new chips show the example turn. Ticket 10 adds the live data (Q34).
- No request went to a model. The recorded requests are byte-equal, so no built-in text changed for the AI.
- The changed probe scripts passed lint and their unit tests. They did not run.

**For you**

- Settings > Prompts > Narration > Messages: read the new fields with **Thinking** on **Inline**, then on **Planning**.

**Mutation check**

- M1 test: names the field of a … run and of its chip
- M2 test: resets … alone from the field named …
- M3 test: with an empty box and one listed action, hidden …, has Send off …
- M4 test: names the field of a … run and of its chip
- M5 same-behavior: the line feeds only the Compare window, which takes each chip's name from the full chip list
- M6 same-behavior: the flag turns on turn summaries, and no text that fills the Reply Format chip reads them
- M7 bar-forbids: the line is the chip's label, and a test of a label fails only when someone changes it on purpose
