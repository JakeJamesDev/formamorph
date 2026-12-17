# 07: The Running Turn Put-Back Record

Status: ready-for-human
Blocked by: 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: a discard races writes made during narration by the player and by background passes (Q17).

**What to build:** the **Running Turn** records the value of each slice from before its runs first wrote it, from the drafts' written-slice records. A discard puts those slices back, drops a lone unpaired user message and restores the last landed choices (Q17). What the player wrote during narration, a partly streamed reply and what background passes landed all stay. The Running Turn's field-by-field put-back goes, the Item Instance put-back included.

- [x] A test shows a discard puts back every slice the turn's runs wrote. `runningTurn.test.ts` "puts back every slice the turn's runs wrote"; the view wiring is guarded by `GameViewer.settleBase.test.tsx` "a Stop while scripts land" (both wiring mutations fail it).
- [x] A test shows a discard keeps a note, a pin and a text edit written during narration. `runningTurn.test.ts` "keeps a note, a pin and a text edit the player wrote during narration".
- [x] A test shows a discard keeps a partly streamed reply and drops a lone user message. `runningTurn.test.ts` "keeps a partly streamed reply" and "drops a lone user message and shows the last landed choices".
- [x] The Running Turn's field-by-field put-back is gone. `TurnUndo`, `holdBeforeBoxUndo` and the setter list in `discardUnpairedUserTurn` are deleted; `landDiscard` writes the record back.

For you: Discard a turn mid-narration after writing a note: the note stays, and the before box's writes are gone.

## Landed

**Not verified**
- None. Every criterion has a test.

**For you**
- Discard a turn mid-narration after writing a note: the note stays, and the before box's writes are gone.
- Stop a turn before its reply after switching a trait by hand while the AI thinks: the switch stays when the Before the AI script changed only stats.

