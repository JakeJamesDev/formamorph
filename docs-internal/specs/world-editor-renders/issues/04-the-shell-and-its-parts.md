# 04: The Shell and Its Parts

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: the spec lists every part and what it reads (D10, D12); the game view's memoized panels are the in-repo example.

**What to build:** The editor's root draws the layout only. The app bar, save status, history pill, section rail, palette and detail footer, tour parts and dialogs become memoized parts that read their own values (spec, D10, D12). Until its tab is split, one host for the open tab calls the unsplit adapter; hidden tabs keep running (D13).

- [ ] Each part named above is its own memoized component and gets no whole-world value or inline prop from the root.
- [ ] Library links, Auto Save and leaving run in always-mounted parts that draw nothing, and hand out only what a part shows (D10).
- [ ] Save, discard and export move out of the root with the parts that run them, and stay stable calls across a typed letter.
- [ ] "This world has hidden data" reaches the app bar as a yes or no.
- [ ] A dialog reads its item when it opens, and stays correct while the world changes behind it.
- [ ] On mobile, the shell redraws for a selection only when the detail opens or closes.
- [ ] Rows for both layouts: a save status change redraws only the save status; opening a dialog redraws only that dialog; a switch between Simple and Advanced redraws the parts that differ.
- [ ] The parts still read the world through the whole-world hook where they need it; ticket 11 moves them.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).

For you: Nothing you see changes. Open a world, use the app bar, the dialogs and the tour once on desktop and once at mobile width.
