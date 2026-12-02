# Spec: Memory Lint

Status: ready-for-agent

Follows the workflow review of 2026-12-01. That review found stale memory is a real accuracy cost. This effort adopts the "LLM wiki" rules from mattpocock's `chief-of-staff`: dated claims, commit citations, and a lint pass.

## Problem Statement

Claude's memory folder for each project holds hundreds of one-fact files. Sessions trust them as true. Many are not: on 2026-12-01 the Formamorph folder held 267 memories plus the MEMORY.md index. They named 370 repo paths, and 18 of those paths no longer existed. Only 33 files cited a commit. 109 files made state claims such as "open", "PARKED" or "ready-for-human", and nothing checked those claims when a spec closed. A session that acts on a stale memory guesses wrong about files, flags and effort state. It then spends tokens to rediscover the truth, or it misleads the user.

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
28. As the user, I want the lint to finish in under 5 seconds, so that session start stays fast.
29. As the user, I want the lint to skip the repo checks when a memory folder has no git repo behind it, so that a project without git still gets the link and index checks.
30. As the user, I want a ticket session in a worktree to lint the main checkout's memory folder, so that worktree sessions get the same check.
31. As the user, I want memories that cite another repo (such as FormamorphServer) checked against that repo, so that its paths and commits never read as dead.
32. As the user, I want a memory to be able to say a path is gone on purpose, so that a claim like "this file does not exist" is not reported as dead.
33. As the user, I want the start line to appear once per new session, not after every compaction or resume, so that it does not repeat.
34. As the user, I want state claims in a memory's description and its index line checked too, so that the summary I skim is as current as the body.
35. As the user, I want ticket-level claims ("08 open") checked against the ticket's own Status line, so that the lint catches the claims memories actually make.

## Implementation Decisions

- **Rulings (grill of 2026-12-01).** Q1 global scope. Q2 a file stamp plus inline dates on state claims. Q3 the lint runs on demand, at close-spec, and at session start. Q4 agents verify, then fix. Q5 verify all files now. Q6 drift only for files with state claims or a cited spec. Q7 the hook shows one count line. Q8 the rules live in a skill, plus one CLAUDE.md line. Q9 an Opus pilot first. Q10 date-only stamps for user and feedback memories. Q11 the user approves deletions from a list. Q12 this spec, with no tickets. Q13 a 15% budget bar.
- **Modules.** A lint script (`memory_lint.py`) beside the global hooks. A session-start hook script that calls it. A global `memory-lint` skill. A step merged into Formamorph's close-spec.

### Stamps and claims

- **Stamp format.** Frontmatter `metadata.verified`. Project and reference memories: `<YYYY-MM-DD> @ <short sha>`. A memory that cites another repo adds that repo's stamp, separated by `;`: `2026-12-01 @ 9614ea0a6; FormamorphServer @ 1a2b3c4`. User and feedback memories: `<YYYY-MM-DD>` alone.
- **The `modified` field stays where it exists.** It records edits, not verification. 21 files lack it; the lint does not require it.
- **State words, a closed list.** The spec Status words (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `in-progress`, `done`, `wontfix`), plus `PARKED`, `OPEN`, `TODO`, `RESOLVED`, `DONE`, and the phrases "not closed" and "not deployed". Uppercase markers count anywhere. Lowercase words count only on a line that also cites a spec folder, a ticket (`issues/NN-…` or "ticket NN" or a bare `NN` in a ticket list), or an `(as of …)` marker. Plain "open" in prose ("Open Chat", "open the file") never counts.
- **Inline date.** A state claim carries `(as of YYYY-MM-DD)` on its line. Existing forms such as "As of 2026-11-18" and "repo check 2026-10-26" count as dates.
- **Scanned text.** The body, the `description:` line, and the file's line in MEMORY.md. A state claim in the index line borrows the file's dates; it needs no inline date of its own.

### Paths and repos

- **Path tokens.** Only backticked tokens and markdown link targets count. A token is a repo path when its first segment is a top-level name from `git ls-tree HEAD`, or it is a relative link that resolves into a known repo. Tokens with `<…>`, globs, or an obvious placeholder name are skipped, and so are gitignored paths.
- **Absent on purpose.** A path in strikethrough (`~~`path`~~`) claims the path does not exist. The lint flags it when it does exist.
- **Other repos.** A line that names a sibling repo (a folder beside the main checkout that is a git repo, such as FormamorphServer) checks that line's paths in that repo first, then in the main checkout. A path is dead only when no candidate repo has it, because "in both repos" lines name the sibling and cite main paths. A path written right after a sibling repo name ("FormamorphServer `GLOSSARY.md`") resolves only in that repo. The stamp's matching repo entry is used for its commit and drift. An unknown sibling repo skips those checks and is not a finding.
- **Memory folder from cwd.** The script resolves the main checkout with `git rev-parse --git-common-dir`, then maps its path to the project folder name: every non-alphanumeric character becomes `-`. A worktree session therefore finds the main checkout's memory folder. Without git, the script maps the cwd itself and runs only the link, index, and stamp-presence checks. If the mapped folder does not exist, the hook prints nothing. Drift and path checks read the main checkout's HEAD.

### Finding kinds

`unwritten-link` (listed, never counted: the memory system treats a `[[link]]` to a memory not yet written as intended), `unindexed`, `dead-index-line`, `dead-path`, `present-path` (a strikethrough path that exists), `state-contradiction`, `undated-claim`, `drift`, `no-stamp`, `unknown-commit`. Output: a JSON list; each finding has a file, a kind, and a detail. Exit 0 when the scan completes, whatever the count. No LLM, no network.

- **State contradiction.** An open-type claim (any state word except `done`, `wontfix`, `DONE`, `RESOLVED`) that cites a ticket is checked against that ticket's `Status:` line. One that cites only a spec folder is checked against `spec.md`. A spec folder without `spec.md` (such as one with only `map.md`) uses its tickets only. It is a contradiction when the cited Status is `done` or `wontfix`.
- **Drift.** For files with state claims or a cited spec, one batched `git log --name-only <oldest stamp>..HEAD` per repo gives the changed paths per commit. A file drifts when a commit after its own stamp touches one of its cited paths. Watched paths are spec folders, code files wherever cited, and `.md` files cited on a claim line; a `.md` cited elsewhere is a pointer. A hit is skipped when the file's old and new text match after removing `**` and extra whitespace, swapping the old→new names of files that same commit renamed, and, in `docs/adr/`, dropping a `**Status:**` header. A `Status:` flip, a `~~` strike, or any other edit still drifts (review of 2026-12-01, after 39 of 39 drift hits that day were mechanical).
- **Speed.** Under 5 s on the Formamorph folder (267 memories). No per-file git calls.

### Hook, skill, close-spec

- **Session-start hook.** A SessionStart hook with matcher `startup`, timeout 10, in the global settings file. At zero findings it prints nothing. Otherwise it returns JSON `additionalContext` with one line: the count and the skill name.
- **Skill.** `memory-lint` holds the writing rule (stamp format, state words, when to update a stamp) and the fix loop: run the script, verify each finding against the code, fix or delete, update the stamp, and ask the user for decisions and deletions.
- **close-spec.** The existing "update the effort's memory file" line in the status-flip step grows to: run the lint and handle the findings that name the closed spec. No second step.
- **CLAUDE.md.** I propose one pointer line for the global CLAUDE.md. The user makes or approves that edit.
- **Settings edits.** The auto-mode classifier may block edits to the global settings file. If it does, I hand the user a tested PowerShell script.

### Verify-all pass

- Runs after the script lands, so the script's findings seed each batch.
- Subagents get batches of memory files. Each one checks the claims against the code and git, and returns fixes, stamps, inline dates, and delete candidates. This session applies the fixes and reviews each diff.
- **Budget, in points.** The usage tool reports the weekly limit as a whole percent. Before the pilot, I read the weekly percent used and set the bar at 15% of what is left, rounded down to whole points. (At 76% used, that is 3 points.) The pilot runs with no other sessions working and is measured as a before-and-after change. If the projected total is over the bar, I stop, report, and propose Sonnet. When the weekly reset is close, I say so, because the pass can wait for it.
- **Stamp survival.** Before the pass, one memory written with a `verified` field is checked after a normal memory write, to confirm Claude Code keeps unknown `metadata` fields.

## Testing Decisions

- One seam: the lint script's CLI. Tests build a temp git repo, a sibling repo, and a temp memory folder, run the script as a subprocess, and assert on the findings JSON. Each finding kind gets a case that fires and a case that stays clean.
- False-positive cases from the real folder become fixtures: "Open Chat" prose, a placeholder path, a path with a space, a gitignored build path, a strikethrough absent path, a sibling-repo path, a ticket-level claim, a map-only spec folder.
- The memory-folder mapping is tested from a worktree of the temp repo.
- The session-start hook is tested through its real stdin path: silent at zero findings, one `additionalContext` line otherwise, silent for a `resume` source.
- A timing test runs the script on the real Formamorph folder and asserts under 5 s.
- Prior art: the `unittest` hook tests beside the global hooks (the ledger tests' `run_hook` helper and temp-repo setup).
- Each guard must bite (test-bar skill). Example: delete the drift check, and its test fails.
- The agent fix loop and the skill steps are not unit-tested. The pilot batch checks them on real memories.

## Out of Scope

- Obsidian setup. The user can open a memory folder as a vault at any time.
- Per-claim commit citations on every line (rejected in Q2).
- Drift on files without state claims (rejected in Q6).
- A weekly scheduled lint (not picked in Q3).
- Checking paths in repos that are not siblings of the main checkout.
- Gitignored paths, build output, and paths outside backticks and links.
- Changes to Claude Code's own memory loader or the MEMORY.md index format.

## Further Notes

- The MEMORY.md index was compacted on 2026-12-01 (165 → 89 lines). Keep its one-line-per-entry shape.
- The mangling rule (non-alphanumeric → `-`) matches every project folder seen so far. Very long paths may be shortened by Claude Code; this is unverified, so the hook stays silent when the mapped folder is missing.
