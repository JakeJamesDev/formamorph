# 05: Effects and Slots Note Chips

Status: ready-for-human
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
- The placement leaves an empty Inventory Updates system prompt empty. Ticket 03 built no such rule, because its chips sit in user messages, so `placeLockedChips` needs it now.
- Stat Updates gets the JSON request's wording of the Skill Effects note, and Stat Pick gets its own. The rows fill in per request.
- The plain-text stat prompts of the built-in presets hold the chips too, with their own wording.
- An empty Stat Updates prompt gets the chips, because it is still sent.
- Equipment Slots is empty in a world without Bodies and in the plain-text request. The slot rules inside the Inventory reply format stay as they are. The [mock](../mock.html) draws this chip in the user message. The system prompt is the right place, because the text is sent there today.
- The shipped stat prompt that a world author starts from holds the two effects chips. No existing world is changed.
- A world that holds one of the new chips needs the new world format. Format 16 is unreleased, so add the signal there if that is still true. Otherwise add a format. Check whether the server's copy of the format list needs the same signal, and report it.

The changelog tells world authors that a custom stat prompt needs the Item Effects chip, or the AI may count an item's changes twice. Update the wiki pages on prompts, prompt chips and world stats. Remind the user of the world format in the landing message.

## Acceptance criteria

- [x] The recorded requests stay the same for every built-in preset and mode, in both request forms. (`npm run record:requests`: 24 of 7,958 cases changed, and none is a built-in preset's)
- [x] A custom preset from before this ticket builds the same requests, apart from the Skill Effects wording in its plain-text stat request. (same recording: the 24 are all `custom … | text endpoints` or `custom … | Skills` stat requests, and only that wording differs)
- [x] An empty Inventory Updates system prompt stays empty after placement. (`lockedChips.test.ts`, "places the chips in an empty pick or stat prompt, and keeps a prompt that is off…")
- [x] An edited note reaches the AI with the item names filled in. With no such items, neither the note nor a blank line is sent. (`turnPasses.test.ts`, "send an edited note with the data filled in…", all three stat requests)
- [x] A world with its own stat prompt and no chip gets no note. (`turnPasses.test.ts`, "add no note to a world stat prompt without the chips")
- [x] A new world stat prompt starts with both effects chips. (the editor starts from the active preset's text: `lockedChips.test.ts`, "ends the stat and inventory prompts of the built-in … preset…", and a DOM read of the World Editor's Stats prompt)
- [x] A world that holds one of the chips needs the new format. The same world without them keeps its lower format. (`world-formats.json`, two cases, and `worldFormat.test.ts`, "puts a custom stat prompt with either shipped note on format 16…")
- [x] The three chips show in the Request Anatomy with example values. (`anatomyPreview.test.ts`, "the chips that hold a note", and DOM reads in Settings)

## Landed

**The world format changed.** A world that holds an Item Effects or Skill Effects chip now needs format 16, which is unreleased. An older Formamorph refuses it. No existing world changes.

**The preset file grew too.** It stays format 3, and an exported preset now holds the three chips. Ticket 03's reminder covers it.

**The server needs no signal.** `contentFormat.js` lists formats with empty signals, because a client publishes its own number. At the release, its table may need a row for format 16, which it uses only for copy.

Placement is step 2 in `src/lib/lockedChips.ts`. The notes are exported from there for ticket 06.

- **A bare chip from the bar:** a chip inserted from the bar above the editor has no note. The wiki says to copy it from a built-in preset.
- **A new world stat prompt** starts from the author's active preset, as before, and not from the shipped text. An author who deleted an effects chip from that preset starts without it. The wiki says so.
- **For ticket 10:** on a built-in preset, the Stat Updates anatomy still draws the plain-text fallback. Its Skill note reads "it stays off the list here", and the editor reads "it gets 0 here". `SAMPLE_STAT_REQUEST` in `previewValuePool.ts` sets that with `textPass: true`.

**Not verified**

- In a running game, the previews of the three chips show the example turn. Ticket 10 adds the live data (Q34).
- No request went to a model. The one changed wording is the JSON note in a custom preset's plain-text stat request, as the spec rules.
- The changed probe scripts passed lint, and a typecheck shows no error on a changed line. The repo typecheck leaves that folder out, and older lines there have errors. The scripts did not run.

**For you**

- World Editor, Advanced mode, Overview > Custom Prompts > Stats: read the two notes at the end of the prompt, reword one, and look at **Preview**.

**Mutation check**

- M1 bar-forbids: the three lines are the chips' labels, and a test of a label fails only when someone changes it on purpose
- M2 test: shows the JSON format of the Clock, not the one for an endpoint that refused JSON
