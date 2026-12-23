# 04: The Test Bench Lists Closed Starts

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec gives each row, the count and the reason. The row uses the select control's own disabled state, so there is no new visual pattern.

**What to build:** the Opening tab lists every Starting Location. A start that no new game can use is disabled and shows the Condition that fails. The count and the start shown match what the game does (Q3, Q5, Q6, D4; spec, The Test Bench start list).

- [ ] Setup Gates says why a start is closed. The reason is the failing Condition as the author reads it, with Conditions hidden from players shown. It is never the Locked text.
- [ ] When the failing gate is on a parent location, the reason names the parent. A start that is both off and locked gives the reason it is off.
- [ ] The list holds every Starting Location and the persona's own start. With none flagged, it holds every location. Off and locked starts get the same disabled row.
- [ ] The count is the number of usable rows.
- [ ] With every listed start closed, the first open location joins as a usable row. With no location open, every start the game draws from is usable.
- [ ] The tab opens on the author's pick if it is usable, then the persona's own start, then the first usable row. A pick that closes gives way to the next one, and a lens change that opens a start makes its row usable.
- [ ] A world with one start, closed or not, shows where the game starts.
- [ ] The Opening Pool comparison takes the table's closed-start rows and loops over usable starts only.
- [ ] A rendered test checks that a closed row is disabled, shows its reason and is not counted. Frames `.scratch/frames/bench-closed-start-dark.png` and `.scratch/frames/bench-closed-start-light.png` show the open list at the docked width.
- [ ] The row's words follow the Writing Guide. Docs: the Test Bench page's Opening section explains a disabled start. One changelog fragment.

For you: in the Opening tab, check that the reason on a disabled start tells you what to fix.
