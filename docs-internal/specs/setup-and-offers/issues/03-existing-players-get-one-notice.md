# 03: Existing Players Get One Notice

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy that players read. The due rule is settled in D14 and D15.

**What to build:** an existing player whose settings use the Semantic Model, and who does not have it, gets one notice on the main menu. It says that the model is on and downloads now, with Turn Off and Keep It (Q6, D13, D14, D15). The prototype shows its shape with `screen=notice`.

- [x] The notice shows once, for a player with the intro behind them, an active setting that uses the model, and no model on the device.
- [x] A player who has the model, or whose settings use it for nothing, never sees it. Nor does a player who came through setup.
- [x] The download starts when the notice shows, and the notice shows its progress or its failure with Retry.
- [x] Turn Off does what Off does in setup. Every other way to close it keeps the model.
- [x] The notice waits its turn after What's New, events and the other one-time notices, and two never show together.
- [x] It shows in a build with the community server off.
- [x] After the notice, stories download and retry the model as they do after setup.
- [x] It covers no main menu control that the player could be about to press, at desktop and mobile width.
- [x] A dev route opens it. Frames in both themes at both widths: `.scratch/frames/notice-<theme>-<width>.png`.
- [x] One changelog fragment. The Settings page names the notice if it describes the download.

For you: read the notice on the main menu and say whether it is clear why it shows.

## Landed

A card in the main menu's corner tells an existing player once about the Semantic Model. The download starts when the card shows. D47 to D51 settled the open questions.

- Frames: `.scratch/setup-and-offers-03/frames/notice-dark-desktop.png`, `.scratch/setup-and-offers-03/frames/notice-light-desktop.png`, `.scratch/setup-and-offers-03/frames/notice-dark-mobile.png`, `.scratch/setup-and-offers-03/frames/notice-light-mobile.png`. The folder also has the preparing, ready and failed states.
- Measured at 1280 and 375 px in all four download states: no menu control moves, and the card covers no footer or tab bar control. The card grows upward, so its buttons stay in place. It meets the edge of the Help tab in some states, and Help stays on top and takes the press.
- Dev route: `#dev?view=mainMenu&modal=semanticModelNotice&downloads=semanticProgress`, also with `semanticPreparing`, `semanticReady` and `semanticFailed`.
- The event poster reports that it is due, so the card also waits while a poster's text loads.
- The backup reminder now also waits for the CUDA offer. Those two could show together before.
- Limit: if the events list itself arrives after the card opened, the poster covers the card, and the card returns after it. After an update, What's New shows first, so the list has time to arrive.
- The German, Spanish and Russian strings are drafts.

**Not verified**

- A real download from the model host on a real connection. Tests drive the real client with a stand-in worker and cache.
- The packaged Windows app and the Android app.
- The CUDA offer and the backup reminder kept apart: no test covers that pair.

**For you**

- For you: read the notice on the main menu and say whether it is clear why it shows.
