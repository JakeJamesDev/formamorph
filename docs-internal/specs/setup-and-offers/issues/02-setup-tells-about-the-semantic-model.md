# 02: Setup Tells the Player About the Semantic Model

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy that players read: the line is the notice that a download runs. The rules themselves are settled in Q3, Q5, Q7 and D11 to D16.

**What to build:** the Emberwatch step has a Semantic Model line that is already on, and its download starts as the step opens. Off deletes the model and turns off what uses it. No story downloads the model before the player is told, and a failed download tries again by itself (Q3, Q5, Q7, D11, D12, D13, D16; spec, Semantic Model choice and Automatic retry).

This ticket owns the Semantic Model choice and the rule for when an automatic download may start. Ticket 03 uses both.

- [ ] The line is on when the step opens, and the download starts then. It shows progress, "on this device", failed with Retry, and off. The line keeps its height in every state.
- [ ] Off deletes the files and turns off every active use: Memory Priority, Scene Recall, Semantic Lore, Diary Priority and Help's Semantic Search. It also answers Help's own question, so a later download does not turn that search on.
- [ ] On again, while the step is open, restores the values that Off changed and downloads again.
- [ ] A failure never blocks Play Emberwatch or Browse Worlds, and the settings stay on.
- [ ] The Downloads list, the progress circle and Settings show the same state as the line.
- [ ] Cancel in the Downloads list counts as Off for this download, also when no setting started it. The app does not download the model again after it.
- [ ] A story that opens starts no download on a device that was never told. A setting that the player turns on in Settings still downloads at once.
- [ ] After the player was told, a missing model that a setting needs downloads again when the connection returns or a story opens. One trigger gives one try. No timer repeats it.
- [ ] A model that is already on the device shows as such, with no download.
- [ ] The dev route shows each state of the line.
- [ ] Docs: the pages that say when the model downloads, in Memory, Settings and Starting a Game. One changelog fragment.

Until ticket 03 lands, an existing player with no model is never told, so their stories download nothing. That is expected.

For you: read the line on the step and say whether it tells a new player enough.
