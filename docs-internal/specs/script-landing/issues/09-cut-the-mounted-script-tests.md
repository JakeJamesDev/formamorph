# 09: Cut The Mounted Script Tests

Status: ready-for-agent
Blocked by: 05, 07, 08, 10, 11
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: long pattern work. A wrongly deleted test hides a gap from the gates, so the keep-list goes to the user before a delete.

## What to build

The order of a script's landing is asserted once, at the Script Landing's interface. The mounted game-view tests keep only what needs React (Q7, Q18).

- Read every mounted game-view test that defines a script. Sort each test case: its assertion can be made at the module's interface, or it needs React.
- Keep one mounted test for each mode (live turn, replay, between turns) and every case that needs React. The lost-write test for Each Turn landings (Turn Landing Q37) is kept.
- Send the keep-list and the delete-list to the spec session and wait for the user's answer before a file is deleted.
- For each deleted case, name the interface test that replaces it. Write the replacement where none exists.

## Acceptance criteria

- [ ] The Landed section holds the full sort: each mounted case, keep or delete, and the reason or the replacement test's name.
- [ ] The user approved the lists before the first delete; the Landed section quotes the approval.
- [ ] Each replacement test is proved to bite: the fault it guards is reinstated once and the test goes red.
- [ ] One mounted test stays for each mode.
- [ ] From ticket 06's landing: the Test Bench's no-run guard (Q17) is proved to bite. A fired item or switch run is reinstated once and the bench test goes red.
- [ ] The mounted game-view test time for the deleted files is measured before and after and stated in the Landed section.
- [ ] The spec's Problem Statement count of mounted script tests is corrected to the number this ticket found.
- [ ] No changelog fragment: nothing a player can see changed.
