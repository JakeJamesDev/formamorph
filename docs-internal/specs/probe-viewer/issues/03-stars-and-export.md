# 03: Stars And Export

Status: done
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet at medium: the prototype's stars and its single-file build are the named example, and the loader seam tests check the result.

## What to build

The agent points the user at cases, and the user can open a run away from the PC.

- **Stars.** A sidecar file per run holds case, optional arm and reason. A star with no arm marks every arm of its case. Starred cases show a mark in the case list and the reason above the case. A filter shows only starred cases, regardless of the arm choice (Q9).
- **Export.** A flag on the viewer's npm script writes one run as a single self-contained HTML file. Repeated prompt text is stored once and referenced, as in the prototype. The file opens on its own, so the agent can publish it as a private artifact page (Q10).
- The probe skill gains one line on starring a run and publishing an export when the user is away.

## Acceptance criteria

- [x] A star with no arm marks every arm of its case; a star with an arm marks only that arm. Test "stars mark every arm for a star with no arm, and only its arm for a star with one"; both rules mutation-tested red.
- [x] The star filter shows the same starred cases under every arm choice. Test "stars filter to every starred case…", plus a Playwright DOM read at 900px: the list was `ferry#1, ferry#2` under tab A and tab B.
- [x] Adding a star changes no record file. Test "stars leave the run header and records untouched" compares every run file before and after.
- [x] The exported file shows the same cases, metrics and stars as the served page with no server running, checked by a scripted Playwright load of the file over HTTP. A scratch Playwright script served the export from a plain static server and read the DOM at 1400px and 900px. The case lists, metric tooltips, star notes, column stars and filtered lists all matched the served page. There were no page errors, and nothing moved on selection.
- [x] The export of the ticket 01 sample run is smaller than the sum of its records' request text. Per the spec-session ruling, the check is the stored request text: 388 chars against 1,337. A shared system section also appears once in the HTML (test "stores each repeated request text once…"; a no-dedupe mutation turns it red). The whole file is 43 KB, because it carries the page code.

## Landed

**Not verified**
- The probe-skill line was NOT added: a hook blocks ticket sessions from editing `.claude/skills/probe/SKILL.md`. The user adds it. The spec session applied it on 2026-12-10.

**For you**
- Star a case and export it: run `npm run probe-viewer -- --star <run id> <case> "<reason>"`, then `npm run probe-viewer -- --export <run id>`. Open the exported file on another device and judge whether the star notes and the ★ Starred only filter read clearly.
