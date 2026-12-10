# 03: Stars And Export

Status: ready-for-agent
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

- [ ] A star with no arm marks every arm of its case; a star with an arm marks only that arm.
- [ ] The star filter shows the same starred cases under every arm choice.
- [ ] Adding a star changes no record file.
- [ ] The exported file shows the same cases, metrics and stars as the served page with no server running, checked by a scripted Playwright load of the file over HTTP.
- [ ] The export of the ticket 01 sample run is smaller than the sum of its records' request text.
