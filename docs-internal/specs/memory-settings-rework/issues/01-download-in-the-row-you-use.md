# 01: Download in the Row You Use

Status: ready-for-agent
Status note: Do not start before `05-switch-to-leaf` of the embedder-upgrade effort lands. It edits the embedding loader and the semantic rows.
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

- [ ] Turning on Semantic Lore with Semantic Memory off starts one download and shows its progress in the Semantic Lore row only.
- [ ] A failure shows the error and Retry in that row, and the setting stays on. Retry starts a new download.
- [ ] Two rows used during one download both show it, and one download runs.
- [ ] Closing and reopening Settings during a download keeps the progress in the same row.
- [ ] A download that play starts by itself shows no progress in Settings.
- [ ] The size shows while the model is missing and goes away when it is on the device, also when the help window downloaded it.
- [ ] Turning off one semantic setting keeps the model while another setting or the help window uses it.
- [ ] The control and the rows below it keep their positions through size text, progress, error and done, measured at 1280 and 390 wide.
- [ ] Frames, dark and light, 1280 and 390 wide: `.scratch/frames/row-progress.png`, `.scratch/frames/row-error.png`.
- [ ] Each guard fails a named test when its bug is put back.
- [ ] The Settings guide page and the Design System rule that describe the shared line match the new display.
- [ ] Changelog fragment, with the unreleased entry on the shared line folded in.

For you: Settings › Output, Advanced. Turn on Semantic Lore on a device without the model, and check that the progress is easy to see in its row.
