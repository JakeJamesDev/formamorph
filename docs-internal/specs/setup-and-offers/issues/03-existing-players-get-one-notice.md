# 03: Existing Players Get One Notice

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy that players read. The due rule is settled in D14 and D15.

**What to build:** an existing player whose settings use the Semantic Model, and who does not have it, gets one notice on the main menu. It says that the model is on and downloads now, with Turn Off and Keep It (Q6, D13, D14, D15). The prototype shows its shape with `screen=notice`.

- [ ] The notice shows once, for a player with the intro behind them, an active setting that uses the model, and no model on the device.
- [ ] A player who has the model, or whose settings use it for nothing, never sees it. Nor does a player who came through setup.
- [ ] The download starts when the notice shows, and the notice shows its progress or its failure with Retry.
- [ ] Turn Off does what Off does in setup. Every other way to close it keeps the model.
- [ ] The notice waits its turn after What's New, events and the other one-time notices, and two never show together.
- [ ] It shows in a build with the community server off.
- [ ] After the notice, stories download and retry the model as they do after setup.
- [ ] It covers no main menu control that the player could be about to press, at desktop and mobile width.
- [ ] A dev route opens it. Frames in both themes at both widths: `.scratch/frames/notice-<theme>-<width>.png`.
- [ ] One changelog fragment. The Settings page names the notice if it describes the download.

For you: read the notice on the main menu and say whether it is clear why it shows.
