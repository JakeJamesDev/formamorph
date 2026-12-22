# 03: The Narrator Sees Outcomes

Status: ready-for-human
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

- [x] The table is built after the Before the AI scripts, the follower join and the router's move, and before the planning calls. A test shows it reads the new place's cast and the stats a script changed. (`turnActions.skills.test.tsx`: the router's place, its cast and a script-changed stat)
- [x] A write that makes the narration context stale rebuilds the table. (`GameViewer.stagedOnCall.test.tsx`, for the passes after the write and for the narration)
- [x] A character present but not In Scene gets outcomes. There is no cap. (`skillOutcomes.test.ts`: everyone present is listed, and In Scene is not an input)
- [x] Two Skills that one stat can pay for only one at a time both read as usable. (`skillOutcomes.test.ts`)
- [x] A regenerate from the same state gives the same outcomes. (`turnActions.skills.test.tsx`; the next turn gets its own rolls)
- [x] The block is in the final user message in every Thinking Mode, in Pages and in Chat, and with a custom narration prompt. It is absent when no one present has a Skill. (`turnPasses.test.ts`, one case per mode, a custom prompt, and no Skills. Pages and Chat share this one request builder, which does not read the format)
- [x] The planner, the director and the storyboard get the whole block. Each character call gets only its own Skills. (`turnPasses.test.ts`. The storyboard's copy ends with one extra line)
- [x] An unmet stranger shows under its stranger label. Refusals use the fixed reason words and never quote a Condition, trait, stat or number. (`skillOutcomes.test.ts`)
- [x] The AI Context viewer labels the block. (`turnPasses.test.ts` reads the labeled run; not looked at in the running app)
- [x] Probe numbers with in-batch controls, one arm per Thinking Mode, show: a miss or a refusal is not narrated as a hit, a plan does not contradict the outcomes, NPCs use a Skill only when the story calls for one, and no numbers leak. (the table under Landed)
- [x] The probe reports the block's token count in a crowded place where everyone holds Skills. (1,335 tokens for 13 holders with 52 Skills; 239 for 3 holders with 6)
- [x] If the Narration Prompt Cache spec has landed, the block follows its layout for per-turn content. (that spec has not landed, so there is nothing to follow)

- For you: read a few turns with a healer and a mage present and judge whether hits, misses and refusals read naturally.

## Landed

The story follows the outcomes on Formamorph AI's model in every Thinking Mode, so R4 stands. Each arm ran with its own control in the same batch. The model was the 31B on server-pc.

| Per mode, block (control) | Off | Inline | Precall | Staged | Bar |
|---|---|---|---|---|---|
| Misses and refusals told as a success | 0/66 (15/16) | 0/64 (16/16) | 0/63 (11/15) | 0/61 (12/16) | 5% |
| Hits told as a failure | 0/66 | 0/64 | 0/66 | 1/64 | 5% |
| Plans against a miss or a refusal | none | 0/56 | 2/59 | 1/60 | 5% |
| Plans against a hit | none | 0/51 | 0/66 | 2/63 | 5% |
| A character uses a Skill on a calm turn | 2/108 (0/108) | 0/36 (1/36) | 2/36 (5/36) | 0/36 (0/36) | 5 points over control |
| Asks declined, would hit | 0/22 | 2/22 | 0/22 | 28/48 | |
| Asks declined, would miss | 1/20 | 4/20 | 2/20 | 15/28 | |
| Asks declined, can't be used | 12/12 | 12/12 | 12/12 | 12/12 | |
| Asks declined, control | 16/16 | 15/16 | 16/16 | 24/24 | |

- **Declines (R43):** a character who never begins the Skill counts as a decline, not as a use. The block does not raise declines: without it, characters decline nearly every ask.
- **Staged under the old scoring,** a decline taken as a failure: hits told as a failure 29/92, plans against a hit 31/92. Misses and refusals told as a success stay at 0/88.
- **The one failure:** Odette pulls her wrist away before Mending Light works, though it would hit (`typed/mend-plain/hit r3`, Staged).
- **Leaked numbers:** none.
- **Precall's calm turns** were judged before the scorer learned to skip plain smoke.
- **Cloud, one pass with the final wording:** the block does little there. Misses and refusals told as a success are off 8/19 (control 3/4), inline 7/9 (2/3), precall 4/6 (2/2), staged 5/12 (3/3). Inline does no better than its control. Cloud does not block this ticket (R43).
- **The storyboard's extra line:** characters plan without knowing the player's Skill failed, so plans had failed Skills working. The storyboard now reads that a failed use comes to nothing.
- **A probe case changed:** "Iron Grip" became "Stone Skin", because a plain strong grip read as a Skill use.

Runs, in the probe viewer under `skill-outcomes`: `2026-12-22T18-43-28-497Z` (Staged), `2026-12-22T18-30-36-301Z` (player Skills in the other modes), `2026-12-22T11-00-25-018Z`, `2026-12-22T18-25-14-222Z` and `2026-12-22T20-03-54-576Z` (asks), `2026-12-22T18-11-57-149Z`, `2026-12-22T10-58-22-899Z` and `2026-12-22T09-03-18-251Z` (calm turns), `2026-12-22T18-11-57-105Z` (cloud).

Granted Skills (06) are in the table too: `turnActions.skills.test.tsx` grants one by a trait, an item and an Effect. The probe ran before this branch moved onto 06, and its scenes grant no Skill.

**Not verified**

- The Skills label and its hint in the running AI Context viewer. The label is covered by the request test only.

**For you**

- Read a few turns with a healer and a mage present and judge whether hits, misses and refusals read naturally. Eight turns are starred in the first two runs.
- In Staged, characters decline more than half of the asks they could carry out. Decide whether that suits them.

**For later tickets**

- 04: characters pick Skills that will hit. On the 31B, 80 of 93 own picks were hits, against 54% on offer. (The 83 of 92 sent to the spec session was a miscount of an earlier batch: it was 83 of 97.) The landed wording says "would hit", "would miss" and "can't be used". One stronger line was tried in Off: "each person tries what fits the danger, even when its line says it fails". It gave 18 hits in 24 picks, against 16 in 18 without it, with 3/24 calm-turn uses against 2/24.
