# Spec: Memory Lint

Status: ready-for-agent

Follows the workflow review of 2026-12-01. That review found stale memory is a real accuracy cost. This effort adopts the "LLM wiki" rules from mattpocock's `chief-of-staff`: dated claims, commit citations, and a lint pass.

## Problem Statement

Claude's memory folder for each project holds hundreds of one-fact files. Sessions trust them as true. Many are not: on 2026-12-01 the Formamorph folder held 268 files, which named 370 repo paths. 18 of those paths no longer existed. Only 33 files cited a commit. 109 files made state claims such as "open", "PARKED" or "ready-for-human", and nothing checked those claims when a spec closed. A session that acts on a stale memory guesses wrong about files, flags and effort state. It then spends tokens to rediscover the truth, or it misleads the user.

## Solution

Every memory carries a stamp that says when it was last verified, and at which commit. State claims also carry their own date. A lint script finds stale memories without an LLM. It runs at session start and reports one count line. It also runs on demand through a skill and at close-spec. For each finding, an agent checks the claim against the code, fixes the claim or deletes it, and updates the file's stamp. It asks the user only for decisions. The rules apply to every project's memory folder, and Formamorph is the first.

A one-time pass verifies all existing memories now. It starts as an Opus pilot to measure cost.

## User Stories

1. As the user, I want each memory to show when it was last verified, so that I can judge how far to trust it.
2. As the user, I want each code-related memory tied to a commit, so that a claim is true at a known point in history.
3. As the user, I want state claims (open, PARKED, ready-for-human) dated inline, so that a fresh fact and a stale fact in one file look different.
4. As the user, I want user and feedback memories stamped with a date only, so that a commit is not cited where it means nothing.
5. As the user, I want a session to see one line at start when memories need attention, so that stale memories get fixed without a lecture.
6. As the user, I want the start hook to stay silent when there are no findings, so that it costs no tokens in the normal case.
7. As the user, I want to run the lint on demand through a skill, so that I can clean memory whenever I like.
8. As the user, I want close-spec to lint the memories that name the closed spec, so that "ready-for-human" claims change when the spec closes.
9. As the user, I want the lint to find wiki links that point to no memory, so that the memory graph has no dead ends.
10. As the user, I want the lint to find memory files the index does not list, and index lines that point to no file, so that the index stays complete.
11. As the user, I want the lint to find repo paths that no longer exist, so that sessions are not sent to deleted files.
12. As the user, I want the lint to find state claims that contradict the cited spec's Status line, so that a closed effort never reads as open.
13. As the user, I want the lint to flag drift when a file with state claims cites paths that changed after its stamp commit, so that claims about live work are checked again.
14. As the user, I want drift ignored for files without state claims, so that daily source edits do not flood the lint.
15. As the user, I want the lint to find a missing stamp and a stamp commit that the repo does not know, so that every memory can be trusted or questioned.
16. As the user, I want an agent to check each finding against the code before it changes the memory, so that the lint never rewrites a claim blindly.
17. As the user, I want the agent to ask me before it changes a decision-type claim (for example, whether a PARKED effort is dead), so that my calls stay mine.
18. As the user, I want memories with nothing true or useful left offered as a delete list, so that I approve each deletion.
19. As the user, I want approved deletions to go to the Recycle Bin, so that I can recover a mistake.
20. As the user, I want every existing memory verified once now, so that the stamps mean something from day one.
21. As the user, I want the first verify batches run on Opus and measured, so that I know the cost before the full pass.
22. As the user, I want the pass to stop and report if it is projected to use more than 15% of this week's remaining limit, so that it does not eat the week.
23. As the user, I want the option to finish the pass on Sonnet after that report, so that the work still completes within budget.
24. As a future session, I want the memory-writing rule to say how to stamp a new memory, so that new memories arrive verified.
25. As a future session, I want one line in the global CLAUDE.md to point to the rule, so that the rule loads on every project without the full text.
26. As the user, I want the lint to work on any project's memory folder, so that every project gets the same protection.
27. As the user, I want the lint to find the memory folder from the session's working directory, so that the hook needs no per-project setup.
28. As the user, I want the lint to finish in a few seconds, so that session start stays fast.
29. As the user, I want the lint to skip the repo checks when a memory folder has no git repo behind it, so that a project without git still gets the link and index checks.

## Implementation Decisions

- **Rulings (grill of 2026-12-01).** Q1 global scope. Q2 a file stamp plus inline dates on state claims. Q3 the lint runs on demand, at close-spec, and at session start. Q4 agents verify, then fix. Q5 verify all files now. Q6 drift only for files with state claims or a cited spec. Q7 the hook shows one count line. Q8 the rules live in a skill, plus one CLAUDE.md line. Q9 an Opus pilot first. Q10 date-only stamps for user and feedback memories. Q11 the user approves deletions from a list. Q12 this spec, with no tickets. Q13 a 15% budget bar.
- **Stamp format.** Frontmatter `metadata.verified: <YYYY-MM-DD> @ <short sha>` for project and reference memories. For user and feedback memories, it is `<YYYY-MM-DD>` alone. A state claim carries an inline `(as of YYYY-MM-DD)`. The existing `modified` field stays. It records edits, not verification.
- **Lint script.** A global Python CLI beside the other hooks. Input: a memory folder and a repo root, both derived from a working directory when not given. Output: a findings JSON list. Each finding has a file, a kind and a detail. Exit 0 when the scan completes, whatever the count. Finding kinds: `dead-link`, `unindexed`, `dead-index-line`, `dead-path`, `state-contradiction`, `drift`, `no-stamp`, `unknown-commit`. It uses no LLM and makes no network calls.
- **Path detection.** The script treats a token as a repo path when it starts with one of the repo's top-level directories, or is a top-level file. It skips globs and placeholders such as `<slug>`.
- **State contradiction.** A memory that names `docs-internal/specs/<slug>` and makes an open-type state claim is flagged when that spec's `Status:` is `done` or `wontfix`.
- **Drift.** For files with state claims or a cited spec, the script flags drift when git shows a commit after the stamp commit that touches a cited path.
- **Session-start hook.** A global SessionStart hook runs the script. At zero findings it prints nothing. Otherwise it prints one line with the count and the skill name.
- **Skill.** A global `memory-lint` skill holds the writing rule (stamp format, when to update a stamp) and the fix loop: run the script, verify each finding against the code, fix or delete, update the stamp, and ask the user for decisions and deletions.
- **close-spec.** Formamorph's close-spec skill gains a step: it runs the lint and handles findings that name the closed spec.
- **CLAUDE.md.** I propose one pointer line for the global CLAUDE.md. The user makes or approves that edit.
- **Verify-all pass.** Subagents get batches of memory files. Each one verifies the claims against the code and git, and returns fixes, stamps and delete candidates. This session applies the fixes and reviews each diff. The pilot uses small Opus batches. After the pilot, I project the full cost against the weekly limit (session usage tool). Over 15%: stop, report, and propose Sonnet.
- **Edits under `.git/hooks`** are not part of this work. Edits to the global settings file may be blocked by the auto-mode classifier. If one is, I hand the user a tested PowerShell script instead.

## Testing Decisions

- One seam: the lint script's CLI. Tests build a temp git repo and a temp memory folder, run the script as a subprocess, and assert on the findings JSON. Each finding kind gets a case that fires and a case that stays clean.
- The session-start hook is tested through its real stdin path: silent at zero findings, one line otherwise.
- Prior art: the `unittest` hook tests beside the global hooks (the ledger tests' `run_hook` helper and temp-repo setup).
- Each guard must bite (test-bar skill). Example: delete the drift check, and its test fails.
- The agent fix loop and the skill steps are not unit-tested. The pilot batch checks them on real memories.

## Out of Scope

- Obsidian setup. The user can open a memory folder as a vault at any time. It needs no work here.
- Per-claim commit citations on every line (rejected in Q2).
- Drift on files without state claims (rejected in Q6).
- A weekly scheduled lint (not picked in Q3).
- Changes to Claude Code's own memory loader or the MEMORY.md index format.

## Further Notes

- The verify-all pass runs after the lint script lands, so the script's findings seed each batch.
- The MEMORY.md index was compacted on 2026-12-01 (165 → 89 lines). Keep its one-line-per-entry shape.
