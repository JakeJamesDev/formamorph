# 02: Options Cross Timings

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Turn Landing ticket 18 reproduced the stale read, and Q8 and Q15 settle the rule. Prompt values change, but no prompt text does. The save shape does not change.

## What to build

An Option that a Script sets reaches every later part of the same turn (Q8, Q15).

Today Before the AI turns on Hard Mode, and After the AI still reads it off.

- Each Timing reads the Options that every earlier Timing of the turn left: At Game Start, Before the AI, On Call, During AI Output, After the AI, and the nested runs before the commit.
- The turn's later prompts, the placeholder pins they print, and Skill results read the latest Options too. Remove the rule that holds back the Options the turn was sent with. The player cannot change an Option while a turn runs.
- A stat re-roll and Regenerate Choices start from the pre-turn Options, then lay each replayed or saved write on in order. Live and replay land together here.
- A turn saved before the script memory record keeps its present Options rule (Turn Landing Q44).
- Enabled Gates and Lock Gates stay as they are (Q12), and so do placeholder pins in a replay (Turn Landing Q40).
- This ticket owns the way a turn carries its latest Gate World from one Timing to the next. Tickets 03 and 04 use it.

## Acceptance criteria

- [ ] Tests at the Turn Landing's interface: an Option set in At Game Start, Before the AI, On Call and During AI Output each reads as set in After the AI.
- [ ] Before the AI sets an Option and turns on a trait that requires it. The trait stays on through the commit, with no extra switch run.
- [ ] An Option that Before the AI sets reaches the narration prompt, a placeholder pin in it, and a Skill result.
- [ ] Mounted tests: a Script that toggles an Option, and one that branches on it, give the turn's result in both re-rolls, after two re-rolls in a row.
- [ ] A mounted test: a turn with no script memory record re-rolls its Options as today.
- [ ] A stopped re-roll leaves the Options as the turn left them.
- [ ] Each present test expectation that stated the old rule of Turn Landing Q44 is listed in Landed, with its old and new value.
- [ ] The Scripts Reference says that Options cross Timings, and that prompts read them.
- [ ] A changelog fragment names both behavior changes: After the AI, and the prompts and Skill results.
- [ ] World and save `.json` shape unchanged.

For you: in a world where Before the AI turns an Option on, play a turn and check that the narration follows it at once.
