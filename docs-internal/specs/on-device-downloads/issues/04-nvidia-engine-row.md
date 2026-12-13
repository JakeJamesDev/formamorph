# 04: NVIDIA Engine Files in the Downloads List

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the ticket has a `For you:` line, because only a desktop build with an NVIDIA card shows the real result.

## What to build

Spec: "The items" (NVIDIA engine files); rulings Q4, Q8, Q11. The NVIDIA engine files get a row in the Downloads list, in the Windows desktop app. The row and the engine panel show the same status and use the same actions.

- The row shows where the files can run, or where files are already installed. It shows nowhere else.
- Download, Cancel and Delete call the engine panel's download, cancel and remove. The panel keeps its controls.
- Cancel keeps the partial files, and the next download continues from them. Nothing turns off.
- Delete asks in the list's own confirmation. While the engine runs, that confirmation also says what the engine panel says today.
- Partial files count as files on the device, so Delete can remove them.
- The checking and installing steps after the transfer show in the status line.

This ticket adds one item to the module and does not change its shared rules.

## Acceptance criteria

- [ ] With a fake desktop bridge: no row in the browser, none without an NVIDIA card, and none with an unsupported card and no files.
- [ ] An unsupported card with installed files shows the row with the reason, and Delete works.
- [ ] A download started in the panel shows in the row, and one started in the row shows in the panel.
- [ ] Cancel keeps the partial files, and Download continues from them.
- [ ] Delete removes installed and partial files. With the engine running, the confirmation says what happens to it.
- [ ] Each install error gives the same text in the row as in the panel.
- [ ] Frames, dark and light, 1280 wide: `.scratch/frames/nvidia-row.png`, `.scratch/frames/nvidia-installing.png`.
- [ ] Each guard fails a named test when its bug is put back.
- [ ] The Connect Your Own AI and Settings guide pages and the help topics name the row.
- [ ] Changelog fragment.

For you: in the desktop app on your NVIDIA card, delete the files from the list, then download them again. Check that the engine panel agrees at each step.
