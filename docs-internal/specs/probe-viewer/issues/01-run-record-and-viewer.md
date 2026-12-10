# 01: Run Record And Viewer

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Opus at medium, the default: new tooling with a clear scope, and the loader seam tests check the result. The prototype in `.scratch/probe-viewer/` is the example.

## What to build

A probe writes a run while it runs, and the user opens it in a dark page in the Browser pane.

- **Shared writer.** A harness module that a probe opens with its run header and feeds records as cases finish. It writes as it goes, so a crashed run keeps what it already wrote. It computes the prompt hashes, the git commit and the dirty flag itself (Q5, Q13). The record shape is in the spec's Implementation Decisions.
- **Run loader.** A pure module that turns a run folder into what the page shows: cases grouped with their arms, and request sections (system prompts split at `##` headings, other messages by position). This ticket owns the loader; tickets 02 and 03 extend it.
- **Viewer server.** A small static server, started by an npm script and a launch configuration entry. It lists the runs and serves the page. On the first open of a run, it measures token counts for each distinct section and output on the cloud default endpoint and caches them in the run folder (Q4).
- **Page.** Dark only.
  - The home page lists runs newest first, and each run has its own URL (Q12).
  - A run view shows the provenance header and a case list that never moves on selection.
  - Each arm sits in its own column, side by side, with the input, metrics, output and collapsible request sections with token counts.
  - Every metric and legend entry has a tooltip built from the header's declarations: what it measures, and whether higher or lower is better (Q3).
- A sample run written by a test fixture, so the page has something to show before ticket 04.
- A changelog fragment (🛠️).

## Acceptance criteria

- [x] A run written with the writer loads through the loader with every case, arm, section and metric intact, and its provenance round-trips, including the dirty flag. (`runLoader.test.ts`: "loads every case, arm, section and metric", "round-trips the provenance")
- [x] A crash after some records still leaves a run the loader reads. ("keeps the records written before a crash mid-write")
- [x] A case missing one arm still shows its other arm. ("shows the arm a case has when it misses the other"; DOM read: one `.no-arm` column on ferry#3)
- [x] Opening a run a second time makes no network calls for token counts. ("are measured on the first open and come from the cache on the second")
- [x] A scripted Playwright load in the Browser pane's width and at 1400px shows the run list and an open case; frames at `.scratch/frames/probe-viewer-01-800.png` and `.scratch/frames/probe-viewer-01-1400.png`, dark. (`.scratch/pv-check.mjs`: run rows read, case opened, body `rgb(23, 23, 26)`, no page errors)
- [x] Each metric pill's tooltip carries the declared explanation and good direction. (unit test "carry the declared explanation and the good direction"; DOM read of `.pill.metric` titles)
- [x] Selecting cases does not move any row in the case list (measured row positions). (bounding boxes of every row equal before and after each selection, at 800 and 1400)

For you: open the viewer from its launch entry and judge whether a run reads clearly.

## Landed

**Not verified**
- None.

**For you**
- For you: open the viewer from its launch entry and judge whether a run reads clearly. (`npm run probe-viewer -- --sample` writes a sample run; frames at `.scratch/probe-viewer-01/frames/probe-viewer-01-800.png` and `.scratch/probe-viewer-01/frames/probe-viewer-01-1400.png`)
