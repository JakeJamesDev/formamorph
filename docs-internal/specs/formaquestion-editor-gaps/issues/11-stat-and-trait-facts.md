# 11: Stat And Trait Facts

Status: ready-for-human
Blocked by: 07, 09, 10
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. Many fields, but each has a clear source and an exact-text test.

## What to build

An author asks how far the AI can move a stat, what a threshold means, why a trait cannot be picked, and what uses it.

- **Stat:** the four limits on what the AI can change, each descriptor's threshold with its unit, Placeholder pins on a descriptor, and morph and color bindings.
- **Trait:** morph and color pins, Placeholder pins, and "used by": each Condition that names the trait, and each item and trait row that gives it.
- **Groups:** a stat's or trait's page holds its group's AI description, pick limits and members. A group gets no page. This includes the groups that an entity owns.

Spec: Q7; New pages (no page of their own); stories 30 to 33, 35.

## Acceptance criteria

- [x] Each fact above is on its page under its tab, with exact-text tests. `statTraitFacts.test.ts`, `tablePages.test.ts`, `fieldTables.test.ts`
- [x] A descriptor at 50 reads as 50% or 50 points, as the editor shows it. Ruled: "From 50%:" or "From 50 of 100:". "reads its threshold in the stat’s unit"
- [x] A trait page lists every Condition and row that names the trait, with a count when cut. the "what uses a trait" tests
- [x] The temporary skips for ticket 11 are gone. `GapTicket` no longer holds `'11'`, and typecheck passes
- [x] A changelog fragment with the topic Formaquestion says what an author can now ask. `docs-internal/changelog.d/formaquestion-editor-gaps-11.md`

## Landed

**For the next tickets**

- "Used by" lines for a trait are in `worldKinds/traitUsers.ts`. It is its own list of Condition hosts, so a new host needs a line there.
- `onOff` moved to `worldKinds/pageText.ts`. `parenthetical` moved to `worldKinds/usedBy.ts`.
- Pick Count presets are in `src/lib/pickCount.ts`, shared with `GroupManager`.
- Ticket 14: the `bodies`, `slots`, `currencies` and `placements` gaps are untouched.
- `statCodeExecutor.preludeCost.test.ts`, "keeps a run that reads no entry near the empty world’s cost", failed in 2 of 3 gate runs and passed alone. This ticket does not touch stat code.

**Not verified**

- No live AI answered from the new lines. The tests read the page text and the request body only.

**For you**

- In the World Editor, open a trait that other items or traits use. Ask Formaquestion "What breaks if I remove it?". Judge whether the answer names the right ones.

