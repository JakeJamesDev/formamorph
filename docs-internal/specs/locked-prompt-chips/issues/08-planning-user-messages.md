# 08: Planning User Messages

Status: ready-for-agent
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

- [ ] The recorded requests stay the same for the four prompts, in every built-in preset.
- [ ] An edited message reaches the AI as written, with its chips filled in.
- [ ] A preset without the new fields sends the shipped messages.
- [ ] A chip whose Prepend holds quotes, backslashes and line breaks reads back the same after a save, an export and an import.
- [ ] Chips stored by released versions read as before, also with a line break or a backslash in Prepend.
- [ ] A world with the escaped spelling needs the new world format.
- [ ] Each of the four prompts shows its whole message in the Request Anatomy.
- [ ] The probe scripts that used the removed helpers still build their requests.
