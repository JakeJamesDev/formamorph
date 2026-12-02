# 14: Formamorph AI Fact Check

Status: ready-for-agent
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

- [ ] The user approved the spend before the first paid call
- [ ] The ledger shows this ticket's spend under $0.40
- [ ] All 24 stories ran in both arms, or the ticket says which did not and why
- [ ] The paired result, its 95% bound and the table by question are in the notes
- [ ] The drop rate, honored forgets and dropped source facts are listed by story
- [ ] The ticket has its `## Verdict`, starting with continue, stop or ask
