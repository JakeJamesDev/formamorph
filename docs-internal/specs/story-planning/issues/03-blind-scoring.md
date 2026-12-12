# 03: Blind Scoring

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Scoring code with unit tests. The narration A/B probe's blind batches are the in-repo example to extend.

## What to build

The scoring for every single-turn score in the spec, and a measure of how much the scores vary by chance.

- **Preference.** AI judges compare two scenes of the same turn. They never see arm names. Each pair is judged twice, once in each order. The report gives the win rate, how often the two orders disagree, and the win rate for pairs of similar length.
- **Unused records used (Q20).** A record counts only when the scene uses a fact from it. A name alone does not count. Report slow and tense turns apart.
- **Continuity and cast errors.** Labeled blind against the story so far and the records. Reuse the fact-error batches.
- **Planner steps.** Does the direction follow the action? Do the named records exist? Do the beats follow the direction and keep the record facts?
- **Format failures and cost.** Counted from the run records.
- **Counting.** Average the runs of one turn first. The turn is the unit. Every difference is reported with its spread.
- **The user's blind sample (Q15).** A dark page that shows pairs without arm names and saves the choices. The report compares them with the AI judges. A choice never moves or resizes the choices.
- **Noise measure.** Narrate Thinking off twice on the sample and score it against itself. Report how far each score moves when nothing changed. From that, propose the numbers the spec leaves open: a win, "clearly beats", "equally well", "not worse", and the runs per arm. The spec session settles them with the user.

This ticket does not need ticket 02. It scores the run record shape that ticket 01 owns.

## Acceptance criteria

- [x] One command writes the blind batches of a run, and one joins the labels and prints the report. *`blind` and `score`, run on the noise run and on a made-up five-arm run that also covered plans and a later `--pairs`.*
- [x] The batches hold no arm name, and the order of each pair is stored apart from them. *Tests `hold no arm name, no pick and no records line` and `give an arm no place of its own`. The key is `blind-key.json`, outside `blind/`.*
- [x] The Off against Off report gives the spread of every score, and the proposed numbers with the reason for each. *Run `planning/2026-12-12T09-30-47-193Z`; both are below.*
- [x] The blind sample page works on that run. A frame is at `.scratch/frames/planning-blind-sample.png`, dark theme, 1280 wide. *It showed 20 pairs, 10 slow and 10 tense, in one layout. Choosing was checked on the two-turn smoke run, so that the 20 pairs stay unchosen: every choice was saved and came back after a reload, and no button moved. After the landing the frame is `.scratch/story-planning-03/frames/planning-blind-sample.png`.*
- [x] Tests cover the two-order join, the length-matched rate, turn averaging, and a record whose name appears without a fact. Each guard is proved to bite. *38 tests in `score.test.ts` and `blind.test.ts`. 31 bugs put back one at a time, and each turned its tests red.*
- [x] The harness README describes the scoring steps. *Section "Score a run".*

## Landed

**Result.** A run is scored blind with `blind`, labeled by one agent per batch, and reported with `score`. Off against Off found no winner, as it should: 55% ± 16 with Opus and 49% ± 15 with Sonnet.

**What chance does** (40 main turns, Off narrated twice, 80 scenes; ± is half the 95% range)

| Score, first Off less second | Opus 5.5 | Sonnet 5.5 |
|---|---|---|
| Win rate | 55% ± 16 | 49% ± 15 |
| The two orders disagree | 5% ± 7 | 17% ± 12 |
| Win rate, similar length (24 of 40 pairs) | 52% ± 21 | 46% ± 19 |
| The longer scene wins | 49% ± 16 | 58% ± 15 |
| Unused records used per scene | -0.03 ± 0.17 | -0.03 ± 0.09 |
| the same, slow turns | +0.05 ± 0.10 | +0.05 ± 0.10 |
| the same, tense turns | -0.10 ± 0.34 | -0.10 ± 0.14 |
| Records the action names, used (5 turns) | 0.00 ± 0.00 | 0.00 ± 0.00 |
| Continuity and cast errors per scene | +0.13 ± 0.25 | +0.05 ± 0.16 |
| Scene words | +11.5 ± 10.2 | same scenes |
| Reply tokens | +13.6 ± 12.2 | same scenes |
| Time per scene (ms) | +266 ± 220 | same scenes |

Prompt tokens are equal. No scene was empty or cut. Off uses about 0.1 unused records and makes about 0.5 errors per scene by Opus's count. `score.json` in the run folder holds every split, slow captured and slow scripted included.

**Chance by runs per arm** (Opus; a minimum, because a planner arm also varies by its plan)

| Score | 1 run | 3 runs | 5 runs |
|---|---|---|---|
| Win rate | ± 16 | ± 9 | ± 7 |
| Unused records, slow | ± 0.10 | ± 0.06 | ± 0.05 |
| Unused records, tense | ± 0.34 | ± 0.19 | ± 0.15 |
| Errors | ± 0.25 | ± 0.15 | ± 0.11 |

**Proposed numbers, for the spec session and the user to settle**

| Term | Proposal | Reason |
|---|---|---|
| Runs per arm | 3 | Chance on the win rate falls to ± 9. Two more runs buy only 2 points and cost two thirds more |
| A win | At least 60%, and the low end of the 95% range above 50% | 60% is just past chance at 3 runs. The range covers arms that vary more than Off |
| Clearly beats (Q4) | At least 65%, and the low end above 55% | A second call costs every turn, so it needs a margin beyond a plain win |
| Equally well (Q18) | Head to head between 40% and 60%, and the range includes 50% | That is what chance alone gives |
| Not worse (Q9) | At least 45%, and the low end above 35% | A 50% result passes with ± 9. A real loss of 10 points does not |
| More unused records, slow | At least 0.10 more per scene than each control, and the low end above 0 | Chance is ± 0.06, and 0.10 doubles what Off uses |
| No more on tense turns | At most 0.20 per scene above today's Planning | Chance is ± 0.19 |
| Errors do not rise | At most 0.15 per scene above each control | Chance is ± 0.15 |

**The judge model, for the user to pick**

| | Opus 5.5 | Sonnet 5.5 |
|---|---|---|
| Tokens for 80 judgments and 80 scene labels | 941,000 | 952,000 |
| Errors found | 41 | 14 |
| Labels the code threw out | 0 | 2 |

- They pick the same winner in 28 of the 32 pairs where both are decided. They count the same unused records in 94% of scenes, and the same errors in 66%.
- Opus is the better labeler here: its orders disagree less, and it finds three times the errors. Its notes read as real errors, and nobody checked each one against its scene.
- The tokens are equal, so the price per token decides. At 3 runs, ticket 04 needs about 130 batches of 20, or about 13 million tokens.
- A labeler costs about 65,000 tokens before it reads a batch. `--pairs-per-batch 40` cuts that part in half for the pairs.

**Choices to know**

- A sentence can count for two records, such as a person's own record and the lore entry about them. One Off scene used three records through one line about the crown. That is most of the tense-turn spread.
- A pair with an empty scene is listed and not judged.
- A labeler sees every arm's scenes of a turn together, in one shuffled order. The judges' pairs of a turn are spread over batches.

**Not verified**

- In this run's scene batches, one Off half always stood first. The review found it, and the batches are shuffled correctly now. The scenes were not labeled again. It can shift the two halves' means, and hardly their spread. The pairs were not affected.
- No planner has been labeled yet. The plan batches and step scores ran only on made-up plans. A plan's own format can still hint at its arm.

**For ticket 02.** `PlannerStep.plan` is the plan as narration got it, without its record line. The labelers read that field.

**For you:** settle the proposed numbers and the judge model with the spec session.
