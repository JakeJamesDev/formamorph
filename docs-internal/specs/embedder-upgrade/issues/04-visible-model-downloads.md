# 04: Visible Model Downloads

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: concurrency. Three places can start, join or watch one download, and a failure must reach all of them.

## What to build

Spec: "Part B: download and cleanup", without the cleanup; ruling Q1. A model download that starts by itself is as visible as one that the player starts. This works on MiniLM: a player whose browser lost the files gets it too.

- The embedding client holds the download state: progress, and the error of the last failed try. Play, Settings and the help window read it. A second request joins a running download and sees its progress.
- In play, the load at the start of a session keeps its behavior. When it fails, Settings shows the error with Retry. The next session tries again, once.
- In the help window, Semantic Search that is on with its model missing starts the download when the window opens, with no offer card. Questions use the other sources until the model is ready.
- When that quiet download fails, the switch stays on, and the Semantic Search row shows the error with Retry. The next open tries again, once.
- A first download that the player starts keeps today's behavior: on failure the switch goes off.
- The ranking call still never starts a download. A player with every semantic feature off gets no download.
- Update the help window's settings guide page with both failure cases.

This ticket owns the load and download state of the embedding client. Ticket 03 can run at the same time and owns its embed call.

## Acceptance criteria

- [x] A download that play started shows its progress in Settings, and its error with Retry. `GameViewer.modelDownload.test.tsx`, "shows its progress in Settings" and "shows its error in Settings, and Retry starts a new one". Also a real download in Chromium: error, Retry, megabytes up to 23 / 23, then no row.
- [x] Two requests during one download start one download, and both see progress. `embeddingWorkerClient.test.ts`, "is joined by a second request"; `Formaquestion.semantic.test.tsx`, "joins a download that play started".
- [x] The help window with the switch on and no model starts one download for each open. With the switch off it starts none. `Formaquestion.semantic.test.tsx`, "starts when the window opens", "tries again once at the next open", "does not start with the switch off".
- [x] A failed quiet download leaves the switch on with Retry. A failed first download turns it off. `Formaquestion.semantic.test.tsx`, "leaves the switch on after a failure" and "shows the failed state, leaves the source off".
- [x] A question during the download gets an answer from the other sources. `Formaquestion.semantic.test.tsx`, "answers a question from the other sources until the model is ready".
- [x] Closing the window or Settings during a download leaves the download running, with no state update after unmount. "goes on while the window is closed", "goes on when Settings closes during it", "leaves no state update behind when the window unmounts".
- [x] Each guard fails a named test when its bug is put back. 30 mutations, one at a time, and each failed a named test.
- [x] Frames of the Semantic Search row and the Settings row with a failed download: `.scratch/frames/download-failed-help.png` and `.scratch/frames/download-failed-settings.png`, dark, 1280 wide. taken with Hugging Face blocked.
- [x] Changelog fragment. `docs-internal/changelog.d/embedder-upgrade-04.md`.

## Landed

The client holds who waits for the model, so a dispose stops a download only when nobody else waits for it (spec session, 2026-12-13). Opening the model from the browser cache shows no progress.

**Not verified**

- Nothing from the criteria.

**For you**

- Settings › Output › Memory, Advanced: the failed row and Retry. Frame: `.scratch/embedder-upgrade-04/frames/download-failed-settings.png`.
- Formaquestion Settings › General › Semantic Search: the failed row with the switch still on. Frame: `.scratch/embedder-upgrade-04/frames/download-failed-help.png`.
- Found, not changed: in Settings, the download row sits above the Semantic Lore checkbox, so turning Semantic Lore on moves that checkbox down while the model downloads. It was so before this ticket.
