# 10: App Counts the Setup Steps

Status: ready-for-agent
Blocked by: 03, 06, 09
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy that players read: the privacy policy must be true and plain. The sending rules copy the offer totals.

**What to build:** the app sends each setup step once per device, the Usage tab shows them, and the privacy policy names them (Q4; spec, Totals and Privacy policy). Ticket 09 has the names.

- [ ] Each step in ticket 09's table is sent when the player reaches it, once per device, with no body, header or credential. A failed send is dropped.
- [ ] Desktop setup and one-step setup send under their own source. A desktop flow that starts at step 3 is still desktop setup.
- [ ] Escape counts as browse. Going back and choosing again adds only a step that was not sent before.
- [ ] A dev server, a debug build and a build with no community server send nothing.
- [ ] The offer's own steps are unchanged, and the low-VRAM card in setup still counts as an offer from setup.
- [ ] The Usage tab shows the setup steps in a group of their own, with an empty state.
- [ ] The privacy policy's section on counting names the setup steps and the notice, and says what is not stored. It asks for no new accept.
- [ ] One changelog fragment.

For you: read the changed section of the privacy policy before the release.
