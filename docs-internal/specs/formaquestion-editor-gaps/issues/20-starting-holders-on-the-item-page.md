# 20: Starting Holders on the Item Page

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. The lines already exist on the owner pages, and an exact-text test shows each one.

## What to build

An author with an item open asks "who has this when the game starts?" and gets the real answer.

- The item's page gains a bold **Starting holders:** block at the end of its first tab, like the "Used by:" block. It is not an editor tab, so it gets no heading.
- One line per starting placement of the item: who or where holds it (You, an entity's name or a location's name), then the count and marks that the owner's page prints for it. Reuse the owner page's line, so both pages say the same.
- A World Option value or On or Off state that places the item adds a line that names the Option and the value.
- With none, the block says "Nothing holds it at the start." A script can still give the item in play, so the line speaks only of the start.
- Long lists are cut at 30 lines, then "and N more", as "Used by:" does.
- **The AI test:** the "not listed" question about the Cold Iron Dagger's holder now has its answer on the page. Put it beside the app and other-item cases, with an answer key: it runs with the control arm and reports its score, but stays out of the 210 and the group bars. Give the "not listed" group a new question about a fact that no page holds. Do this before ticket 17's first scored batch.

Spec: ruling N2; Facts to add ("Item"); story 17.

## Acceptance criteria

- [x] An item's page lists each starting holder with its count and marks, in an exact-text test with You, an entity, a location and a World Option value — `ownerFacts.test.ts`, "lists each holder"
- [x] An item with no starting holder says "Nothing holds it at the start." — `ownerFacts.test.ts`
- [x] A rename of a holder reaches the next index — `ownerFacts.test.ts`
- [x] The cut shows a count — `ownerFacts.test.ts`, "and 3 more"
- [x] The holder case and the new "not listed" case are in the AI test, and a default-cloud-model run of both, with the control arm, is in the ticket — table below
- [x] A changelog fragment with the topic Formaquestion says what an author can now ask — `formaquestion-editor-gaps-20.md`

## Notes

- Ticket 16 may run at the same time and touches the AI test cases too. Check with it before you edit the case file.
- MeroMero runs lock the PC. Run one only in a window the user gives.

For you: Open an item that an entity starts with, and ask Formaquestion "who has this at the start?".

## Landed

**AI test** (default cloud model, 5 runs for each question, run `2026-12-15T02-00-19-444Z`, no failed request):

| Case | Group | Shipped | Control |
|---|---|---|---|
| Dagger holder | holder (report only) | 5/5 | 0/5 |
| Author credit | not-listed | 5/5 | 5/5 |

- The control had no request for the author question. I captured five from the control commit (`d3d3138c`) and appended them. The other saved requests did not change.
- The holder answer key changed after the review. The table is the same run, scored again with the new key.
- The review found one mismatch that stays: a row whose holder is gone gets no line on the item page. The World Option page prints it as "Recipient: not set".
- Two review agents ran (Opus): standards and spec.

**Not verified**

- Nothing is unticked. The probe ran these two cases only, so there is no bar verdict.

**For you**

- Open an item that an entity starts with, and ask Formaquestion "who has this at the start?".
