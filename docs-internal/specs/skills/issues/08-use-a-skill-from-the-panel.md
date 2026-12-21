# 08: Use a Skill From the Panel

Status: needs-info
Status note: Also waits for the Chat Action List tray effort (R17), which has no tickets yet. The spec session sets this to `ready-for-agent` when that tray has landed.
Blocked by: 04, 05, 07
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: save shape and turn landing: the first Action List entry that waits, and a new landing step at Send.
Spec: `docs-internal/specs/skills/spec.md` (Action List, Turn Pipeline (waiting uses), UI; Q21, Q22, R8, R11, R13, R14, R16–R18)

## What to build

The player presses Use on a Skill, picks a target when it needs one, and the Skill waits in the Action List. The button becomes Cancel. At Send the Skill lands before the narration, and the narrator writes its real result.

No result shows before Send, for Skills that always hit too.

## Acceptance criteria

- [ ] Pressing Use writes nothing to stats, Effects or cooldowns. It adds one waiting `skill` entry with its user, Skill and targets.
- [ ] Use becomes Cancel in the same spot, and a second click cancels the use. The tray row cancels it too, and it does not have to be the newest entry.
- [ ] A "one" Skill opens a target pick of the characters present.
- [ ] The panel subtracts the cost of every waiting Skill, so a second Skill the stat cannot pay for reads as unusable. One Skill can wait once.
- [ ] At Send, waiting uses land in list order before the Before the AI scripts: cost, cooldown, rows, then the script with `args.by` as `'player'`.
- [ ] A use that is no longer possible at Send lands nothing, charges nothing and logs why.
- [ ] The narrator reads a landed use as already used, with its result. A hidden entry still lands, and its Skill is left out of the Skills block.
- [ ] A typed use of a Skill already used from the panel is not charged again, shown or hidden, in Pages and in Chat.
- [ ] The sent entry shows hit, miss or not used.
- [ ] A regenerate reopens the list with its Skills waiting, and the same state gives the same roll. A stat re-roll does not land panel uses again and leaves live waiting entries waiting.
- [ ] A save with a waiting entry loads with it still waiting. The entry kind has its own case in the load check.
- [ ] Use is off while a turn runs.
- [ ] A changelog fragment is written. The final report gives the export-shape reminder for the save format.

- For you: queue a Skill, cancel it, queue it again and press Send. Judge whether it is clear that the Skill waits until Send.
