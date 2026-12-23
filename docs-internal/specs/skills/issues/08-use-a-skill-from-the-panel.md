# 08: Use a Skill From the Panel

Status: ready-for-human
Blocked by: 04, 05, 07, 10
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: save shape and turn landing: the first Action List entry that waits, and a new landing step at Send.
Spec: `docs-internal/specs/skills/spec.md` (Action List, Turn Pipeline (waiting uses), UI; Q21, Q22, R8, R11, R13, R14, R16–R18)

## What to build

The player presses Use on a Skill, picks a target when it needs one, and the Skill waits in the Action List. The button becomes Cancel. At Send the Skill lands before the narration, and the narrator writes its real result.

No result shows before Send, for Skills that always hit too.

## Acceptance criteria

- [x] Pressing Use writes nothing to stats, Effects or cooldowns. It adds one waiting `skill` entry with its user, Skill and targets. *`actionListRunner.test.ts`, and the live check sent no request on Use.*
- [x] Use becomes Cancel in the same spot, and a second click cancels the use. The tray row cancels it too, and it does not have to be the newest entry. *Measured in the browser: the same point holds Cancel, then Use. Runner and tray tests cancel an older entry.*
- [x] A "one" Skill opens a target pick of the characters present. *`GamePanels.skills.test.tsx`; the player is in the pick (R59).*
- [x] The panel subtracts the cost of every waiting Skill, so a second Skill the stat cannot pay for reads as unusable. One Skill can wait once. *`skillRows.test.ts` and `actionList.test.ts`.*
- [x] At Send, waiting uses land in list order before the Before the AI scripts: cost, cooldown, rows, then the script with `args.by` as `'player'`. The in-app and docs text for `args.by` names both values. *`turnActions.queuedSkills.test.tsx`.*
- [x] A use that is no longer possible at Send lands nothing, charges nothing and logs why. *Same file: a cost it can't pay, and a Skill the player lost.*
- [x] The narrator reads a landed use as already used, with its result. A hidden entry still lands, and its Skill is left out of the Skills block. *Same file and `skillOutcomes.test.ts`.*
- [x] A typed use of a Skill already used from the panel is not charged again, shown or hidden, in Pages and in Chat. *`skillPass.test.ts`; Pages and Chat share one send path.*
- [x] A stat-pass change that repeats a landed panel use does not land, live and on a stat re-roll (R51). It goes through ticket 10's rule. *`turnActions.queuedSkills.test.tsx`, live and on a stat re-roll.*
- [x] The sent entry shows hit, miss or not used. *`actionList.test.ts`; the live check read "Used Heal on Archivist: hit".*
- [x] From page two on, a regenerate reopens the list with its Skills waiting, and the same state gives the same roll. A page-one regenerate clears them with the rest of the list. A stat re-roll does not land panel uses again and leaves live waiting entries waiting. *`turnActions.queuedSkills.test.tsx`.*
- [x] A save with a waiting entry loads with it still waiting. The entry kind has its own case in the load check. *Same file, through the save codec; `actionList.test.ts` for the load check.*
- [x] Use is off while a turn runs. *`GamePanels.skills.test.tsx`, and the live check.*
- [x] A changelog fragment is written. The final report gives the export-shape reminder for the save format. *`docs-internal/changelog.d/use-a-skill-from-the-panel.md`.*

## Landed

A queued Skill is an Action List entry of the kind `skill` with no outcome. `queue` and `cancel` in the Action List Runner add and remove it. `landQueuedSkills` lands it at Send, before the Before the AI scripts.

**Probe** (server-pc, `gemma-4-31b-it-qat`, also the judge; 240 turns). A turn counts when the page shows the use with its real result.

| Mode | Hit, before | Hit, now | Miss, before | Miss, now |
| --- | --- | --- | --- | --- |
| Off (told line) | 12/12 | 12/12 | 12/12 | 12/12 |
| Inline | 8/12 | 11/12 | 0/12 | 12/12 |
| Precall | 3/12 | 12/12 | 0/12 | 11/12 |
| Staged | 4/12 | 12/12 | 0/12 | 11/12 |

"Did not work" with Thinking off: 12/12 both ways. With no Skill used, no turn showed one (0/24). "Before" is the Skills block without the two new sentences: one asks for the use on the page, the other leaves only the other Skills unused. Run, in the probe viewer under `skill-outcomes`: `2026-12-23T05-32-48-851Z`. Four turns are starred.

**Not verified**

- No test covers a trait's switch script that a queued Skill fires and that ends after a Stop.
- With Thinking on, only the Skills block carries the result. A shown Skill that could not land reads there as a normal refused row, so the narrator does not learn that the player tried it.
- A stopped or failed turn gives back the Skill, but its log line stays, as a Before the AI script's does.
- The cloud default model is not probed.
- The help search vectors are not rebuilt.

**For you**

- Queue a Skill, cancel it, queue it again and press Send. Judge whether it is clear that the Skill waits until Send.
- Look at a waiting Skill and at the sent line: `.scratch/skills-08/frames/use-waiting-dark-desktop.png` and `.scratch/skills-08/frames/sent-dark-desktop.png`.
