# 07: Narration Message Chips

Status: ready-for-agent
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

- [ ] The recorded requests stay the same for every built-in preset and thinking mode.
- [ ] A custom preset from before this ticket builds the same requests, also with a blank Actions or Effects message.
- [ ] Clearing Actions, Effects, Skills, Inline Plan or Turn Plan removes that text from the request in every mode.
- [ ] With the Turn Plan chip in the user message and its field cleared, Planning and Staged send the plan once.
- [ ] The same holds for the Skills chip in Inline, Planning and Staged.
- [ ] Inline Plan shows only in Inline, and Turn Plan only in Planning and Staged. Changing the mode and back keeps their text.
- [ ] The editor names the skipped messages in each mode, and the named ones are the ones missing from the request.
- [ ] Each new chip shows in the Request Anatomy, and no run there is called a thinking instruction unless it is one.

For you: read the new fields in Settings, under Narration, with Thinking on Inline and on Planning.
