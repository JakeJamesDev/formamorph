# 01: Download in the Row You Use

Status: ready-for-human
Status note: The LEAF switch that this ticket waited for landed as fa260bab13 (2026-12-13).
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the ticket has a `For you:` line, and concurrency. Several rows and the help window can start, join or release one download.

## What to build

Spec: "The model" and "The rows"; rulings Q15, Q17, Q21, Q27. A semantic row in Settings shows its own download. Semantic Lore, Semantic Memory and the present dependent rows all use it, so nothing is lost while the later tickets move each setting out of Semantic Memory.

- The shared download line below the semantic checkboxes goes away. Progress, or an error with Retry, takes the place of the description line in the row that the player used.
- If the player uses two rows during one download, both show it. The choice of row survives closing and reopening Settings, until the download ends.
- The description line gives the download size until the model is on the device. The size comes from the model's pin.
- The line keeps a fixed height, so no state of it moves a control.
- A failed download leaves the setting on.
- A download that starts by itself at the start of a session shows nothing in Settings. The help window's own display does not change.
- One place answers "does an active setting need the model". The indexer, the release of the model, and the rows read it. Tickets 02 to 05 each change their own part of that answer.

This ticket owns the row's download display and that shared answer.

## Acceptance criteria

- [x] Turning on Semantic Lore with Semantic Memory off starts one download and shows its progress in the Semantic Lore row only. *Test `shows the progress of one download, in no other row`, and a real download in Chromium.*
- [x] A failure shows the error and Retry in that row, and the setting stays on. Retry starts a new download. *Test `shows the error and Retry, stays on, and Retry starts a new download`, and in Chromium with Hugging Face blocked, then Retry to the end.*
- [x] Two rows used during one download both show it, and one download runs. *Test `shares the download with a second row that is used during it`.*
- [x] Closing and reopening Settings during a download keeps the progress in the same row. *Test `keeps the progress, and later the error, when Settings closes and opens again`.*
- [x] A download that play starts by itself shows no progress in Settings. *`GameViewer.modelDownload.test.tsx`: `shows no progress and no error in Settings, and the setting stays on`.*
- [x] The size shows while the model is missing and goes away when it is on the device, also when the help window downloaded it. *Four tests in `the download size`; one downloads from the help window. In Chromium the size stays gone after a reload.*
- [x] Turning off one semantic setting keeps the model while another setting or the help window uses it. *Tests in `the release of the model` and `a loaded model`.*
- [x] The control and the rows below it keep their positions through size text, progress, error and done, measured at 1280 and 390 wide. *35 controls, 0 moved, in both themes at both widths. `e2e/settings-model-rows.spec.ts` guards it at 1280 and 375.*
- [x] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/row-progress.png`, `.scratch/frames/row-error.png`. *Eight frames, named `row-<state>-<theme>-<width>.png`.*
- [x] Each guard fails a named test when its bug is put back. *28 bugs put back one at a time; each failed a named test. The held height fails the Playwright spec.*
- [x] The Settings guide page and the Design System rule that describe the shared line match the new display. *`docs/Settings.md`, Output › Memory; `docs/Design-System.md`, the same-spot rule and the settings mapping.*
- [x] Changelog fragment, with the unreleased entry on the shared line folded in. *`changelog.d/memory-settings-rework-01.md` replaces the old entry. The old entry goes in a follow-up on main.*

For you: Settings › Output, Advanced. Turn on Semantic Lore on a device without the model, and check that the progress is easy to see in its row.

## Landed

Four rulings came from the spec session: Retry in one of two failed rows shows in both; an error stays until a success, the setting going off, or a download that starts by itself; a parent row turned on above a stored Semantic Memory starts and shows the download, with no size text; the fragment replaces the old changelog entry.

- **Shared answer:** `embeddingModelNeeds` in `src/lib/embeddingModelNeeds.ts`. Tickets 02 to 05 change their own line there. `rowsNeedingModel` beside it says which rows may show a download.
- **Who holds the model:** play with its settings, the help window and the Test Bench each hold it. Before, the last semantic setting going off unloaded the model under an open help window. Turning Semantic Search off now frees a model that nobody else holds.
- **A row:** give it `modelRow('<row>')` in `OutputSettingsSection.tsx`. `ModelHint` draws the line, and `HeldLine` keeps its height.
- **Size:** `bytes` in `embeddingModelPin.json`. `npm run check:embedding-model` compares it with the upload.
- **For the next tickets:** the Output section of `docs/Settings.md` is almost at the help index's 6,000-character limit. Past it the section splits, and `bundledDocsIndex.test.ts` fails.
- **Review, not changed:** with the size added, the Semantic Lore and Scene Recall descriptions pass 12 words while the model is missing. The size goes away after the download.

**Not verified**

- The progress in a production build. Settings renders in full on each percent, as before this ticket. In the dev build, on a fast connection, that froze the bar for about 4 s near the end.
- A German, Spanish or Russian reader's view of the changed texts. They are drafts.

**For you**

- Settings › Output, Advanced. Turn on Semantic Lore on a device without the model, and check that the progress is easy to see in its row.
- Frames: `.scratch/memory-settings-rework-01/frames/row-progress-dark-1280.png`, `.scratch/memory-settings-rework-01/frames/row-progress-light-1280.png`, `.scratch/memory-settings-rework-01/frames/row-progress-dark-390.png`, `.scratch/memory-settings-rework-01/frames/row-progress-light-390.png`, `.scratch/memory-settings-rework-01/frames/row-error-dark-1280.png`, `.scratch/memory-settings-rework-01/frames/row-error-light-1280.png`, `.scratch/memory-settings-rework-01/frames/row-error-dark-390.png`, `.scratch/memory-settings-rework-01/frames/row-error-light-390.png`.
