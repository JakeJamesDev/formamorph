# Reviewer findings by diff size

What each of the two review subagents (standards and spec) found, and what the fold-in used, by the size of the ticket's diff. Ticket 10 of Ticket Flow Speed; it informs Q24.

> ⚠️ Two limits, both measured in the hand checks below:
> - **Spec findings are overcounted about 2×.** Spec reports list what they checked and found correct as plain items, and the script counts many of those.
> - **"Used" is a file-name match.** It holds for the standards reviewer and is rough for the spec reviewer. Read the per-ticket split (which reviewer had a used finding) as an estimate, not a count.
>
> "Std" in the tables means the standards reviewer.

## Sample

- Ticket sessions whose `/implement` claim falls on 2026-12-04 to 2026-12-07 (UTC), in the formamorph and FormamorphServer transcript folders. Read with `ticket_sessions` from `~/.claude/hooks/ticket_audit.py`.
- **111 tickets counted:** 75 formamorph, 36 FormamorphServer.
- Dropped: 4 formamorph sessions that never landed, 4 sessions with no review (1 formamorph, 3 server).
- Kept with 0 code lines (they fall in the 100-or-fewer band): 3 tickets whose change was all in `docs-internal/`.
- Sessions with a second review: **0**. Of the 119 ticket sessions in the folders, 115 started exactly two reviewer subagents (one standards, one spec) and 4 started none.

## Counting rules

| Term | Rule |
|---|---|
| Diff size | Added plus deleted lines of the landed code commit, without `docs-internal/` and `docs/Changelog.md`. The commit is the sha in the session's `Landed <branch> on main as <sha>` output. For the three tickets whose hook files the spec session committed in the hooks repo (ticket-flow-speed 01 and 02, view-test-cost 01), that hooks commit is added, as a server ticket takes its size from the server commit. |
| Reviewer | The first subagent whose description names a standards review, and the first that names a spec review. |
| Finding | One top-level list item of the reviewer's final report. Left out: items in a section that lists what is fine ("Clean", "Checked and correct", "none found"), items that only say nothing is wrong, and file lists. |
| Fold-in window | From the first reviewer's return to the session's first prepare. |
| Used finding | A finding that names a file (path or file name, in the item or its section heading) that the main session edited in the fold-in window. Edits to the ticket file do not count. |

**Known bias.** One edit to a named file can match several findings, including ones the fold-in did not act on, so "used" is an upper bound. A finding that names no file can never count as used, so it also undercounts. The hand checks measure both.

Findings that name no file:

| Diff lines | Std | Spec |
|---|---|---|
| ≤ 100 | 41 of 107 | 80 of 103 |
| 101–200 | 17 of 72 | 46 of 64 |
| 201–400 | 51 of 144 | 76 of 109 |
| > 400 | 280 of 659 | 393 of 594 |
| **All** | **389 of 982** | **595 of 870** |

## Results

Columns: findings and used findings per reviewer; then tickets by which reviewer had at least one used finding.

### Both repos

| Diff lines | Tickets | Std findings | Std used | Spec findings | Spec used | Std only | Spec only | Both | Neither |
|---|---|---|---|---|---|---|---|---|---|
| ≤ 100 | 14 | 107 | 48 | 103 | 12 | 7 | 0 | 4 | 3 |
| 101–200 | 10 | 72 | 48 | 64 | 10 | 4 | 0 | 5 | 1 |
| 201–400 | 18 | 144 | 45 | 109 | 12 | 4 | 1 | 7 | 6 |
| > 400 | 69 | 659 | 195 | 594 | 73 | 17 | 1 | 36 | 15 |
| **All** | **111** | **982** | **336** | **870** | **107** | **32** | **2** | **52** | **25** |

### formamorph

| Diff lines | Tickets | Std findings | Std used | Spec findings | Spec used | Std only | Spec only | Both | Neither |
|---|---|---|---|---|---|---|---|---|---|
| ≤ 100 | 10 | 74 | 28 | 70 | 10 | 5 | 0 | 3 | 2 |
| 101–200 | 8 | 62 | 44 | 60 | 10 | 3 | 0 | 5 | 0 |
| 201–400 | 9 | 69 | 21 | 65 | 6 | 2 | 1 | 3 | 3 |
| > 400 | 48 | 485 | 127 | 423 | 54 | 9 | 1 | 25 | 13 |
| **All** | **75** | **690** | **220** | **618** | **80** | **19** | **2** | **36** | **18** |

### FormamorphServer

| Diff lines | Tickets | Std findings | Std used | Spec findings | Spec used | Std only | Spec only | Both | Neither |
|---|---|---|---|---|---|---|---|---|---|
| ≤ 100 | 4 | 33 | 20 | 33 | 2 | 2 | 0 | 1 | 1 |
| 101–200 | 2 | 10 | 4 | 4 | 0 | 1 | 0 | 0 | 1 |
| 201–400 | 9 | 75 | 24 | 44 | 6 | 2 | 0 | 4 | 3 |
| > 400 | 21 | 174 | 68 | 171 | 19 | 8 | 0 | 11 | 2 |
| **All** | **36** | **292** | **116** | **252** | **27** | **13** | **0** | **16** | **7** |

## Small diffs: what one reviewer alone would have missed

A ticket counts when the other reviewer had at least one used finding (script counts, both repos).

| Diff lines | Tickets | Standards alone misses a used spec finding | Spec alone misses a used standards finding | Both had one | Neither had one |
|---|---|---|---|---|---|
| ≤ 100 | 14 | 4 | 11 | 4 | 3 |
| 101–200 | 10 | 5 | 9 | 5 | 1 |
| ≤ 200 | 24 | 9 | 20 | 9 | 4 |

The same counts on the 9 hand-checked tickets of 200 lines or fewer, script beside hand:

| Diff lines | Checked tickets | Standards alone misses (script / hand) | Spec alone misses (script / hand) |
|---|---|---|---|
| ≤ 100 | 8 | 3 / 4 | 7 / 7 |
| 101–200 | 1 | 1 / 0 | 1 / 1 |
| ≤ 200 | 9 | 4 / 4 | 8 / 8 |

The totals match, but they come from different tickets: the script and the hand agree on the split in 5 of these 9.

**What this data cannot show.** The proposal under discussion was one reviewer that covers both standards and spec, not dropping one of the two. "Only one reviewer had a used finding" says nothing about what a combined reviewer would miss.

## Hand checks

Ten tickets, read in full: both reports, then every edit and message of the fold-in. The hand count applies the same rules by meaning, not by pattern. Checks 1 to 5 were used to tune the script's patterns; checks 6 to 10 were read after the script was frozen.

Each cell is findings / used.

| # | Ticket | Lines | Std script | Std hand | Spec script | Spec hand | Who had a used finding (script → hand) |
|---|---|---|---|---|---|---|---|
| 1 | seasonal-menu 02 | 43 | 7 / 1 | 7 / 4 | 8 / 0 | 5 / 2 | std → both |
| 2 | translation-corrections 12 | 10 | 7 / 7 | 6 / 1 | 5 / 1 | 4 / 2 | both → both |
| 3 | library-migration 01 | 77 | 6 / 3 | 5 / 1 | 5 / 0 | 5 / 0 | std → std |
| 4 | script-landing 07 | 77 | 8 / 4 | 4 / 4 | 10 / 8 | 3 / 0 | both → std |
| 5 | sign-in-name-match 03 | 92 | 2 / 0 | 2 / 0 | 0 / 0 | 0 / 0 | neither → neither |
| 6 | view-test-cost 03 | 65 | 10 / 6 | 8 / 5 | 12 / 0 | 6 / 2 | std → both |
| 7 | abuse-limits 04 (server) | 63 | 4 / 4 | 4 / 4 | 6 / 2 | 2 / 1 | both → both |
| 8 | new-year-menu 01 | 128 | 7 / 5 | 9 / 6 | 14 / 1 | 0 / 0 | both → std |
| 9 | seasonal-menu 03 | 619 | 10 / 4 | 9 / 6 | 8 / 0 | 8 / 4 | std → both |
| 10 | formamorph-ai-call 02 (server) | 94 | 5 / 1 | 4 / 2 | 7 / 0 | 1 / 0 | std → std |
| | **Total** | | **66 / 35** | **58 / 33** | **75 / 12** | **34 / 11** | **5 of 10 agree** |

What the checks show:

- **Standards counts are close.** Script 66 findings and 35 used, hand 58 and 33. Per ticket, the used count is off by up to 6 (check 2: one rewritten file matched every finding that named it).
- **Spec findings are overcounted about 2×.** Spec reports often list what they checked and found correct as plain items (checks 4, 8, 10). The script counts those as findings.
- **Spec "used" is wrong per ticket in both directions.** The totals agree (12 and 11), but they come from different tickets. Spec findings rarely name a file, so real fold-ins are missed (checks 1, 6, 9), and confirmations that name an edited file are counted as used (check 4).
- **The ticket split agrees in 5 of 10, and in 2 of the 5 held-out checks (7 and 10).** Every disagreement is about the spec reviewer.
- **Ticket-file fold-ins are out by rule.** In research tickets the spec reviewer's findings are often folded into the ticket's report (checks 2, 3, 6), and none of those count.

## Reproduce

The script is not in the repo. It is `reviewer_findings.py` in the Ticket Flow Speed group's shared side-session notes folder on the author's machine, run with `python reviewer_findings.py --json out.json`. It imports `ticket_sessions`, `read_jsonl`, `tool_uses`, `tool_results`, `is_edit`, `parse_time` and `stamp` from `~/.claude/hooks/ticket_audit.py`.
