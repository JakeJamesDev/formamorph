# 02: Setup Tells the Player About the Semantic Model

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy that players read: the line is the notice that a download runs. The rules themselves are settled in Q3, Q5, Q7 and D11 to D16.

**What to build:** the Emberwatch step has a Semantic Model line that is already on, and its download starts as the step opens. Off deletes the model and turns off what uses it. No story downloads the model before the player is told, and a failed download tries again by itself (Q3, Q5, Q7, D11, D12, D13, D16; spec, Semantic Model choice and Automatic retry).

This ticket owns the Semantic Model choice and the rule for when an automatic download may start. Ticket 03 uses both.

- [x] The line is on when the step opens, and the download starts then. It shows progress, "on this device", failed with Retry, and off. The line keeps its height in every state.
- [x] Off deletes the files and turns off every active use: Memory Priority, Scene Recall, Semantic Lore, Diary Priority and Help's Semantic Search. It also answers Help's own question, so a later download does not turn that search on.
- [x] On again, while the step is open, restores the values that Off changed and downloads again.
- [x] A failure never blocks Play Emberwatch or Browse Worlds, and the settings stay on.
- [x] The Downloads list, the progress circle and Settings show the same state as the line.
- [x] Cancel in the Downloads list counts as Off for this download, also when no setting started it. The app does not download the model again after it.
- [x] A story that opens starts no download on a device that was never told. A setting that the player turns on in Settings still downloads at once.
- [x] After the player was told, a missing model that a setting needs downloads again when the connection returns or a story opens. One trigger gives one try. No timer repeats it.
- [x] A model that is already on the device shows as such, with no download.
- [x] The dev route shows each state of the line.
- [x] Docs: the pages that say when the model downloads, in Memory, Settings and Starting a Game. One changelog fragment.

Until ticket 03 lands, an existing player with no model is never told, so their stories download nothing. That is expected.

For you: read the line on the step and say whether it tells a new player enough.

## Landed

The Emberwatch step tells a new player about the Semantic Model, and the download starts there. D30 to D33 settled the open questions.

- Frames: `.scratch/setup-and-offers-02/frames/semanticProgress-dark-1280.png`, `.scratch/setup-and-offers-02/frames/semanticProgress-light-1280.png`, `.scratch/setup-and-offers-02/frames/semanticFailed-dark-375.png`, `.scratch/setup-and-offers-02/frames/semanticOff-dark-375.png`. The folder has all five states in both themes.
- The panel is 142 px high at 1280, 186 px at 375 and 226 px at 320 in all five states. Play Emberwatch stays in the same place.
- For ticket 03: `useSemanticModelChoice(shown)` is the choice and `SemanticModelLine` draws it. It marks the device as told while `shown` is true.
- Limit: when Cancel in the Downloads list, not the line, turned the uses off, On gives the defaults and not the earlier values. The step covers the Downloads circle, so no click reaches this. It matters if ticket 03's notice leaves the circle in reach.
- Load Game inside a game also counts as a story that opens, so it gets one try.
- The German, Spanish and Russian strings are drafts.

**Not verified**

- A real download from the model host on a real connection, and a real loss and return of the connection. Tests drive the real client with a stand-in worker and cache.
- The packaged Windows app and the Android app.

**For you**

- Read the line on the step and say whether it tells a new player enough.
- The line is two sentences, 18 words. The Writing Guide asks for 12 in a setting's brief line. I kept both sentences because this line is also the notice of the download.
