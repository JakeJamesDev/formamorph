# 03: The Narrator Sees Outcomes

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: prompt text: the Skills block reaches the narration and every planning call, and its probe decides whether R4 stands.
Spec: `docs-internal/specs/skills/spec.md` (Outcome table, Narrator context, Probe gate; Q23, Q26, R4–R6, R8–R10, R12)

## What to build

Before each narration, the engine rolls every Skill of the player and of each character present, with no AI call. The narrator and the planning calls read the outcomes in a Skills block, so a typed use or a character's use is written as a hit, a miss or a refusal.

This ticket owns the outcome table and the block. The table can hold an "already used" outcome and can leave a Skill out; 08 feeds both. No use changes the game state yet, so nothing in this ticket is announced to players as working.

**Stop point:** if the narrator does not follow the outcomes, stop before landing and send the numbers to the spec session. R4 reopens on that evidence.

## Acceptance criteria

- [ ] The table is built after the Before the AI scripts, the follower join and the router's move, and before the planning calls. A test shows it reads the new place's cast and the stats a script changed.
- [ ] A write that makes the narration context stale rebuilds the table.
- [ ] A character present but not In Scene gets outcomes. There is no cap.
- [ ] Two Skills that one stat can pay for only one at a time both read as usable.
- [ ] A regenerate from the same state gives the same outcomes.
- [ ] The block is in the final user message in every Thinking Mode, in Pages and in Chat, and with a custom narration prompt. It is absent when no one present has a Skill.
- [ ] The planner, the director and the storyboard get the whole block. Each character call gets only its own Skills.
- [ ] An unmet stranger shows under its stranger label. Refusals use the fixed reason words and never quote a Condition, trait, stat or number.
- [ ] The AI Context viewer labels the block.
- [ ] Probe numbers with in-batch controls, one arm per Thinking Mode, show: a miss or a refusal is not narrated as a hit, a plan does not contradict the outcomes, NPCs use a Skill only when the story calls for one, and no numbers leak.
- [ ] The probe reports the block's token count in a crowded place where everyone holds Skills.
- [ ] If the Narration Prompt Cache spec has landed, the block follows its layout for per-turn content.

- For you: read a few turns with a healer and a mage present and judge whether hits, misses and refusals read naturally.
