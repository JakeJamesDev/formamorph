# 07: The Running Turn Put-Back Record

Status: ready-for-agent
Blocked by: 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: a discard races writes made during narration by the player and by background passes (Q17).

**What to build:** the **Running Turn** records the value of each slice from before its runs first wrote it, from the drafts' written-slice records. A discard puts those slices back, drops a lone unpaired user message and restores the last landed choices (Q17). What the player wrote during narration, a partly streamed reply and what background passes landed all stay. The Running Turn's field-by-field put-back goes, the Item Instance put-back included.

- [ ] A test shows a discard puts back every slice the turn's runs wrote.
- [ ] A test shows a discard keeps a note, a pin and a text edit written during narration.
- [ ] A test shows a discard keeps a partly streamed reply and drops a lone user message.
- [ ] The Running Turn's field-by-field put-back is gone.

For you: Discard a turn mid-narration after writing a note: the note stays, and the before box's writes are gone.
