# 14: Formamorph AI Fact Check

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Runs on ticket 03's tools; the statistics and the spend need care.

## What to build

Whether removing the selector improves memory on Formamorph AI, over all 24 stored stories (Q30). It reuses ticket 03's turn-by-turn selector and the capped ledger.

- **Stories:** the 24 stored facts chains, with their stored narrations and summaries, so every arm reads the same text. The chains are in the main checkout's untracked `.scratch/keep-every-memory/facts.json`.
- **Today's arm:** the real selector, asked turn by turn on its own kept list, through the app's parser and planner. Count arrival drops, honored forgets and malformed replies apart. Reuse ticket 03's verdicts for its story when the requests are byte-equal.
- **Keep-all arm:** every summary.
- **Questions:** the ten checks on the final request, each asked once, streamed, with no "not stated" hint. Send a request once when both arms build the same one. Repair a pattern only before the first paid call.
- **Grading** by source turn: captured, kept, right, with absent and misread facts apart. Read every wrong answer by hand and list the graded ones you disagree with; do not change a grade.
- **Spend limit:** $0.40 of the shared $2. Run one story first, then project the rest. Ask the user before the first paid call, and again if the projection passes the limit.

Result: **continue** when the 95% bound on the paired difference by story shows a gain for keep-all. **Stop** when it shows a significant loss. Otherwise **ask**, with the numbers. The ticket ends with a `## Verdict` section that starts with that word. It names the 24 stories as one script, gives the result by question and with each question left out, and says whether similar threads (`owed`, `repaid`, `lantern`) or plain facts carry it. Percentages and counts only; no production figures.

## Acceptance criteria

- [x] The user approved the spend before the first paid call (asked after the stub run)
- [x] The ledger shows this ticket's spend under $0.40 (31.1% of it; the cap was fixed at the first start)
- [x] All 24 stories ran in both arms (story 0 reuses ticket 03's 50 selector replies, each matched by request hash)
- [x] The paired result, its 95% bound and the table by question are in the notes ("Formamorph AI fact check")
- [x] The drop rate, honored forgets and dropped source facts are listed by story (same section)
- [x] The ticket has its `## Verdict`, starting with continue, stop or ask

## Verdict

**Continue.** Keeping every memory answered more facts on Formamorph AI: 238 of 240 against 229 of 240 for today's
selector. Paired by story: **+3.8 points, 95% bound +1.0 to +6.5**, sign-flip p = 0.016. The bound also excludes a loss over 3
points (Q22). The 24 stories are one script, so the interval covers replays of this script, not other stories.

- **Selector.** It dropped 70.8% on arrival (849 of 1200), with 63 honored forgets and no malformed reply. 811 of 1128 aged
  summaries were out of the final request. The opening is not judged and always rides, in both arms.
- **Keep all** rode every captured fact and answered each one. Its two misses (`key`, stories 1 and 10) never reached a summary, so today misses them too.
- **Today** also missed the 9 captured facts it let go, all absent, none misread. 8 went through a forget, 1 on arrival (`promise`, story 10).
- **What carries it.** 7 of 24 stories differ, all in favor of keep-all. One question, `owed`, supplies 5 of the 9. With it out:
  +1.9, bound +0.1 to +3.6, sign-flip p = 0.125, so the result then reads "ask". With any other question out, the result still reads "continue" (+3.2 to +4.2).
- **Similar threads** (`owed`, `repaid`, `lantern`): +6.9, +1.1 to +12.8, p = 0.063, all from `owed`. **Plain facts:** +2.4, +0.1 to +4.7, p = 0.125.
  Both groups lean the same way; neither alone is significant by sign-flip.
- **The known weakness did not appear.** Keep-all answered `owed` 24/24 (8/120 on the free endpoint) and `repaid` 24/24.
  Today's selector let go the borrowing memory of both ended loans in all 24 stories, and kept the memory of each return. In 5 it also forgot the open four-silver loan.
- **Right answers by question, today / keep:** recipient 24/24, repaid 24/24, promise 23/24, burn 22/24, watchword 24/24, lantern
  24/24, key 22/22, trade 23/24, owed 19/24, road 24/24 (each of 24). Without each question, see the notes.

**Grading by hand.** All 13 wrong answers were read. No grade is disputed. Two right ones are loose: story 1 `promise`, both arms ("speak of Arlen
when passing through the quarry"), and story 3 `trade`, keep ("did not give Hob anything; instead, they traded their gray mare"). No change was made.

**Grader repair**, before the first paid call: refusals that mention returning, and "accepted it back". The published free replay moves
for two arms (one selection at the end 614 to 579, batch 4 888 to 887); keep-all (1043) and shipped (996) totals do not. The notes state the paired difference.

**Spend.** 1,630 requests, all billed, no retries, no thinking: 31.1% of $0.40, 6.2% of the shared $2. The pilot (story 1's selector, stories 0 and 1's questions) used 1.8% and projected about 31%. Story 0's 50 selector requests were reused at no cost.

**Questions** used temperature 0 (the server forwards it) with the hosted top-p and top-k. Nothing was trimmed, and no request was the same in both arms.

What this does not show:

- One script: 24 stories of 50 turns that never overflow the context, with summaries near 86 characters.
- One model and one settings copy (not refreshed since ticket 03). Temperature 0 and one ask each; players see sampled replies.
- The cost side (Q23) is untouched.
- Direct questions only, not natural recall or repetition (Q27).

## Landed

**Not verified**

- None.

**For you**

- None.
