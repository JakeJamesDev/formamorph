# 05: Effects and Slots Note Chips

Status: ready-for-agent
Blocked by: 03 — Reply Format Chip
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: it moves prompt text and raises the world format.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Locked Chips", "Placement in presets that exist", "Worlds"; Q2, Q9 and Q26)

## What to build

Three notes that the app adds become chips with editable text around live data.

| Chip | Prompts | Locked part |
|---|---|---|
| Item Effects | Stat Pick, Stat Updates, world stat prompt | the item names |
| Skill Effects | Stat Pick, Stat Updates, world stat prompt | one line per Skill with the stats it moves |
| Equipment Slots | Inventory Updates system prompt | the slot names |

- The instruction around the data is the chip's Prepend and Append. So is the blank line before the chip. With no data, nothing of it is sent.
- Add a placement step for the three chips. The order stays Reply Format, Item Effects, Skill Effects.
- Stat Updates gets the JSON request's wording of the Skill Effects note, and Stat Pick gets its own. The rows fill in per request.
- The plain-text stat prompts of the built-in presets hold the chips too, with their own wording.
- An empty Stat Updates prompt gets the chips, because it is still sent.
- Equipment Slots is empty in a world without Bodies and in the plain-text request. The slot rules inside the Inventory reply format stay as they are. The [mock](../mock.html) draws this chip in the user message. The system prompt is the right place, because the text is sent there today.
- The shipped stat prompt that a world author starts from holds the two effects chips. No existing world is changed.
- A world that holds one of the new chips needs the new world format. Format 16 is unreleased, so add the signal there if that is still true. Otherwise add a format. Check whether the server's copy of the format list needs the same signal, and report it.

The changelog tells world authors that a custom stat prompt needs the Item Effects chip, or the AI may count an item's changes twice. Update the wiki pages on prompts, prompt chips and world stats. Remind the user of the world format in the landing message.

## Acceptance criteria

- [ ] The recorded requests stay the same for every built-in preset and mode, in both request forms.
- [ ] A custom preset from before this ticket builds the same requests, apart from the Skill Effects wording in its plain-text stat request.
- [ ] An edited note reaches the AI with the item names filled in. With no such items, neither the note nor a blank line is sent.
- [ ] A world with its own stat prompt and no chip gets no note.
- [ ] A new world stat prompt starts with both effects chips.
- [ ] A world that holds one of the chips needs the new format. The same world without them keeps its lower format.
- [ ] The three chips show in the Request Anatomy with example values.
