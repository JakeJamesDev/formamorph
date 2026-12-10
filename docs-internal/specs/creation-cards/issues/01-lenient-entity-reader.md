# 01: Lenient Entity Reader

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Model rationale: the default. A clear-scope parser rewrite that its unit tests and the review can check; the Create probe scorer is a caller, not a prompt change.

## What to build

The entity block reader accepts the ways a model really writes an entity block, and it rejects a block only when Add cannot build an entity from it (spec Q3, Q5–Q9, Q12, Q13). The reader takes a field schema per kind, so a later location card reuses it (Q7). The entity schema is Name and AI Description.

The trigger case: a Create reply wrote a Name line and an AI Description of `AGE:` and `SEX:` lines plus three paragraphs, six sentences in all. Today that block fails on the sentence cap. After this ticket it reads, and the answer shows it as a card with Add on.

This ticket owns the shape of the reader's problem list. Ticket 02 reads it for the disabled Add tip, so each problem must be a kind the card can name (no Name, no AI Description, two Names), not only a free-text line.

## Acceptance criteria

- [ ] The trigger block (a Name line, then an AI Description that opens with `AGE: 36 years old` and `SEX: Female` and runs six sentences over several paragraphs) reads as valid, and the whole text after the label is its AI Description
- [ ] `**Name:**`, `- Name:` and `**AI Description:**` label lines read as their plain labels (Q5)
- [ ] Known labels read in any order: an AI Description line before the Name line still gives both fields (Q6)
- [ ] An unknown `Word:` line inside a field stays that field's text (Q6)
- [ ] An unknown label before any known field becomes the first line of the AI Description (Q8)
- [ ] There is no sentence cap and no length problem (Q9)
- [ ] `Description:` starts the AI Description field (Q13)
- [ ] Invalid is exactly: no Name, no AI Description, or two Name lines (Q3, Q12). Each comes back as its own problem kind
- [ ] The Create probe scorer calls the same reader, so its pass and fail counts follow these rules
- [ ] The answer test that shows an invalid block as code moves its fixture to a block that is still invalid under these rules (no Name), so ticket 02 changes only the rendering
- [ ] A test proves each leniency rule bites: reinstating the old rule (cap, unknown-label rejection, strict order) fails it

For you: none. Ticket 02 carries the card's look.
