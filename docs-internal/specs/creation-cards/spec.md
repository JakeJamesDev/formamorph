# Spec: Creation Cards

Status: done
Status note: 2026-12-10, tickets 01–03, last landing 84aa62b80. Review: one doc line and the changelog fixed, 3 gaps deferred to the backlog. Gates green on 2026-12-10.
Spec session: creation-cards — spec

## Problem Statement

Formaquestion's Create replies draft entities in fenced `entity` blocks, and each block renders as a card with **Copy** and **Add**. Today one parser call decides both whether a block is valid and what kind of block it is. A block that fails the strict read stops being a card and becomes a plain code block, and that code block offers script **Insert**.

The trace that showed it (2026-12-10): asked for a sister for an existing character, the Mascot wrote a correct `entity` block in the world's own style (`AGE:` and `SEX:` lines, then three paragraphs). The AI Description ran to six sentences, over the cap of four. The card showed while the block streamed, then turned into code with an Insert-as-script button. The block holds no code.

A location card is planned next. With a third kind of fence, content-based fallback cannot tell the kinds apart.

## Solution

The fence tag decides the kind of block. Validity decides only whether Add is on. The parser accepts the common ways a model writes labels, and it rejects a block only when Add cannot build anything from it.

## Rulings

Settled with the user on 2026-12-10; Q8–Q13 came from the grill the same day. These overturn the Q38 and Q61 parser rules of the Formaquestion Intents spec, and its line "An invalid block renders as a plain code block with Copy".

| # | Ruling |
|---|---|
| Q1 | The fence tag decides the kind, never the content. `entity` is an entity card, `location` a location card, a script language is code with Copy and Insert, and any other tag or no tag is code with Copy only |
| Q2 | A card fence stays a card in every state: streaming, valid, invalid |
| Q3 | Invalid means Add cannot build the thing: a missing Name, a missing AI Description, or two Names (Q12). An invalid card shows Add disabled, and its tip names the problem |
| Q4 | Script Insert shows only on script-language fences. Today it shows on every fence |
| Q5 | The parser strips markdown wrappers from a label line (`**Name:**`, `- Name:`) before it matches the label |
| Q6 | Only known labels start or end a field, in any order. An unknown `Word:` line inside a field is that field's text, so `AGE: 36` stays in the AI Description |
| Q7 | One reader takes a field schema per kind. The entity schema is Name and AI Description. The card and the probe both call it, as before |
| Q8 | An unknown label before any known field becomes the first line of the AI Description |
| Q9 | The AI Description has no sentence cap and no length warning. The entity rider keeps "one to four sentences" as guidance, so the prompt does not change |
| Q10 | Script Insert shows on `js` and `javascript` fences only. Untagged fences, `ts` and every other tag get Copy only |
| Q11 | The location schema is decided in the location card's own spec. This spec only keeps the per-kind schema open |
| Q12 | Two Name lines make the block invalid: the model likely merged two entities. The tip says the block has two names |
| Q13 | `Description:` also starts the AI Description field |
| Q14 | Unlabeled lines before any known field open the AI Description, as Q8 lines do (ticket 01) |
| Q15 | The Name is its label line's first non-empty value. Further lines before the next known label go to the AI Description in document order: lines before its label open it, lines after it has started append to it (ticket 01) |
| Q16 | `Name:` with an empty value reads the next non-empty line as the Name (ticket 01) |
| Q17 | A second AI Description or Description label is valid: that line stays text inside the one AI Description (ticket 01) |
| Q18 | Q8 and Q14 lines count as an AI Description, so a block with them and a Name but no AI Description label is valid (ticket 01) |
| Q19 | One matching wrapper (`**`, `__`, `*`, `_`, backtick) around the whole Name value is stripped. The AI Description keeps its text as written (ticket 01) |
| Q20 | Problems are kinds, not text: `noName`, `noAiDescription`, `twoNames`. The schema lists fields with their labels and whether each runs multi-line (ticket 01) |
| Q21 | An invalid block with no World Editor open shows the problem tip: opening the editor does not fix the block (ticket 02) |
| Q22 | A block with several problems shows only the first, in the order no Name, two Names, no AI Description (ticket 02) |
| Q23 | An invalid card shows no extra warning mark. A missing Name leaves the name slot blank; the problem lives in Add's tip (ticket 02) |

## Testing Decisions

- The Create probe counted `readEntityBlock` failures. Under these rulings fewer blocks fail, so its earlier numbers do not compare with new runs. Re-run its control arm before reading a change.

## Out of Scope

- Replies that promise a block and write none. In the same trace, two of three Create replies said "here is the entity block" and ended with no fence. This is a model compliance issue for the Create probe, not the parser.
- The location card itself. This spec only keeps the design open for it.
