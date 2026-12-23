# 04: Story Uses Land

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: prompt text, save shape and concurrency: a new pass, stored uses on the turn record, and the landing order against the Inventory and stat passes.
Spec: `docs-internal/specs/skills/spec.md` (Skill pass, Turn Pipeline, Narrator context (stat line), Probe gate, Log; Q22, Q23, Q25, R3–R6, R8)

## What to build

The player types "I cast Heal on Mara", or a character casts one in the story. After narration, the Skill pass finds the use and the engine lands the result it already rolled: cost, cooldown and rows, with log lines and stat deltas that name the Skill. A stat re-roll replays the same uses.

This ticket owns the Skill pass, the stored uses, the log lines and the stat-pass line. Scripts come in 05.

## Acceptance criteria

- [x] The pass runs only when the table holds at least one hit or miss, and not on a written page one. (`skillUses.test.ts` "sends nothing when…"; `turnActions.skills.test.tsx` for page one)
- [x] A failed or malformed pass lands no uses and the turn finishes, in serial and in parallel mode. (`skillUses.test.ts` "lands no use and finishes the turn", both modes)
- [x] A detected use lands with the outcome the narrator saw, with no second check of cost, cooldown or Condition. Two uses that overspend one stat both land and stop at its min. (`skillUseLanding.test.ts` "no second check", "two uses that overspend")
- [x] A refused Skill, an unknown Skill or user, a second use of one Skill by one holder, and a Skill marked already used all land nothing. (`skillPass.test.ts` "drops an unknown Skill…"; `skillUseLanding.test.ts` for refusals)
- [x] Targets resolve against the Inventory pass's owner list, new arrivals and stranger labels included. Only "one" reads the returned targets, and the first valid one wins. With no valid target the use charges nothing and logs why. (`skillUseLanding.test.ts`, seven target cases)
- [x] Uses land after the Inventory changes and before the stat-pass deltas. They land through `landSkillUse` from 02, with the turn's inventory state. (`turnReplay.test.ts` "lays the turn's saved Skill Uses over what the Inventory pass left"; `turnActions.skillUses.test.tsx`)
- [x] The cooldown starts at the turn's final end, a turn length changed by a script included. (`turnLanding.effects.test.ts` "starts a landed use's cooldown at the turn's final end")
- [x] The stat re-roll replays the stored uses with their outcomes and does not rerun the pass. The record round-trips in the save. (`turnActions.skillUses.test.tsx`, re-roll and save and load)
- [x] The stat pass and the Stat Pick get a line that names the usable Skills and the stats they change, and that does not claim the readings already hold the changes. (`skillPass.test.ts`; `turnActions.skillUses.test.tsx`, live and on a re-roll)
- [x] The log shows each hit, miss and refusal with its stat changes, and stat deltas name the Skill as their source. (`skillUseLanding.test.ts`, line tests)
- [x] The pass has pinned samplers and a preset field, and shows in the AI Context viewer. (samplers and preset field by test, Settings row read in the preview; the viewer label by the request test)
- [ ] Probe numbers with in-batch controls show: a typed use is detected, an unrelated action gives no use, and the stat pass does not double a Skill's change, live and on a re-roll.
- [x] The probe compares the hit rate of the Skills NPCs use with the authored chance. A skew is reported to the spec session, with a reworded outcome tried first. (Ticket 03 on Formamorph AI's model: 80 of 93 NPC picks were hits, against 54% on offer. Its Landed notes give the one stronger line it tried.) (reworded, tested in all four Thinking Modes; numbers below)
- [x] The glossary gains Skill pass. A changelog fragment is written. (`GLOSSARY.md`, `skills-04.md`)
- [x] The final report gives the export-shape reminder for the save format. (in the final report)
- [x] The Skills docs page no longer says that Skills do nothing in play (R23). (`docs/World-Editor-Skills.md`, "How a Skill Works in Play")

- For you: type a few Skill uses in your own words, and let a companion heal you. Check that the log matches the story.

## Landed

The story's Skill uses land with the outcome the narrator was told. The probes ran on Gemma 4 31B QAT on server-pc (the default 31B since 2026-12-22), so do not compare them with ticket 03's stock 31B. The cloud default ran too.

**Finding uses**

| | 31B | Cloud |
|---|---|---|
| Written cases, every use named | 48/48 | 36/36 |
| Written cases, wrong target | 0/48 | 0/36 |
| Unrelated turns with a use named | 0/36 | 0/27 |
| Real 31B stories, use missed or extra | 2/220, 0/220 | 11/240, 7/240 |

The 220 stories are this ticket's own. The 240 are ticket 03's.

**Stat pass: a Skill's own stats moved again**

| | Control, no line | Line, live | Line, re-roll |
|---|---|---|---|
| 31B, stat pass | 52/64 | 8/64 | 7/64 |
| 31B, Stat Pick | 48/64 | 31/64 | not run |
| Cloud, stat pass | 24/96 | 31/96 | 31/96 |

- The line now names whose stat each one is, and says the change "gets 0 here". The first wording left 14/20 on the 31B.
- No real change was lost on the 31B (0/24 per arm). Cloud lost 6/36 with the line and 12/36 without it.
- **Open:** all 8 live repeats on the 31B are the wound of Ember Dart, which is counted twice on every run of both its attack cases. Four other wordings did not fix it. One that names a wound (`alike`) fixed one of the two cases on the 31B and none on cloud. Ticket 10 fixes it in the engine (R51).
- The line does not help the cloud's stat pass.

**NPC picks.** The Skills block gained one sentence: "Nobody here knows how their own will turn out: each reaches for the Skill that suits the moment, and its result shows only then."

| | New | Old |
|---|---|---|
| Own picks that hit, Off (99 of 192 on offer) | 44/57 | 43/47 |
| Skills used, hits | 44/99 | 43/99 |
| Skills used, misses | 13/93 | 4/93 |
| Calm turns with a use: Off, Inline, Precall, Staged | 1/36, 2/18, 1/18, 0/18 | 2/36, 2/18, 0/18, 0/18 |
| Misses told as a success: Off, Inline, Precall, Staged | 0/25, 0/15, 0/16, 0/14 | 0/20, 0/15, 0/16, 0/10 |
| Asks declined, would miss: Off, Inline, Precall, Staged | 1/14, 1/8, 0/8, 2/8 | 6/14, 1/8, 0/8, 6/8 |

A skew remains: 77% of picks hit, against 52% on offer. No refused Skill was on offer in these runs. The own-pick rate was measured in Off only.

Runs, in the probe viewer. `skill-pass`: `2026-12-23T01-08-46-241Z` (31B cases), `2026-12-23T01-37-55-914Z` (31B stories), `2026-12-23T00-50-06-583Z` to `2026-12-23T01-04-14-972Z` and `2026-12-23T01-41-33-760Z` (line wordings), `2026-12-23T01-46-36-393Z`, `2026-12-22T21-43-36-500Z` and `2026-12-22T21-45-28-077Z` (cloud). `skill-outcomes`: `2026-12-23T01-16-54-895Z` (own picks), `2026-12-23T01-25-21-160Z` and `2026-12-23T01-32-34-626Z` (Off), `2026-12-23T01-53-45-746Z` to `2026-12-23T02-25-28-474Z` (other modes).

The run files are not in git. Ticket 10 reuses the saved stat-pass replies in `skill-pass`, so keep them. They are in the main checkout's `testing/baseline/runs/`, with a copy in `%LOCALAPPDATA%\Claude-Data\claude_pzs8sxrjxfjjc\side-session-notes\local_2269b9a5-d2ab-49fc-92b5-c9d35f03cbe4\skills-04-runs`.

**Not verified**

- The stat pass does not double a Skill's change: false for wounds on the 31B, and for the cloud default. Ticket 10 takes this part.
- The new sentence on the cloud default.
- The Skill Updates label in the running AI Context viewer. The request test covers it.
- The Settings row in the light theme.

**For you**

- For you: type a few Skill uses in your own words, and let a companion heal you. Check that the log matches the story.
- Use an attack Skill, and see whether its target loses more health than the Skill says.
- Read the two starred stories in `2026-12-23T01-16-54-895Z`: one where both characters miss, one where a Skill hits.

**For later tickets**

- 05: a row that runs a script does nothing yet when a use lands.
- Two present strangers with one label cannot be told apart, so a One Skill aimed at that label logs "No target here" and charges nothing. The Inventory pass has the same rule.
- 10: the stat pass counts a wound twice. `stats/burn-bram` and `stats/dart-odette` in `2026-12-23T01-08-46-241Z` hold the replies.
- `docs/Changelog.md` still says that playing with Skills isn't in yet, in three In Progress entries. They stay for close-spec (R23).
- The AI Context text "Skills you and everyone here have" breaks the Writing Guide's term rule.
