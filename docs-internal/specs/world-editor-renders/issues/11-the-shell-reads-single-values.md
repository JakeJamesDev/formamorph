# 11: The Shell Reads Single Values

Status: ready-for-agent
Blocked by: 05, 10
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: D7 and D8 settle how each value travels; ticket 10 holds the example.

**What to build:** The editor's root and its always-present parts stop reading the whole world, so typing no longer redraws the shell. Derived values, the world's identity values and the shared hooks get per-value reads (spec, D7, D8).

- [ ] Each derived value in D7 that ticket 10 did not move reaches its readers from the provider's own render, in its own context, and keeps its identity while it is equal. No effect publishes one.
- [ ] The world's id, its load, its stored flag, the change from another browser tab and the world metadata get per-value reads.
- [ ] Every hook that two or more tabs share, or that the game and the editor share, takes per-value reads. The game's result stays the same. Ticket 10 moved the ones that Effects runs. The Landed section lists all of them, so tickets 12 to 14 only use them.
- [ ] The root, the app bar, the save status, the history pill, Find, the Test Bench run, the tour host, the library links and the selection check hold no whole-world read. Neither do the parts that took over the interim host's jobs in ticket 09: the History reveals and place, the open tab's layout, the entity pick, the editor actions' inputs, and the Import Media and Optimize Images runs.
- [ ] The redraw test counts every always-mounted part and run, those from ticket 09 included. It fails when one runs for a value it does not read.
- [ ] A test shows that the selection check runs when only the Tool draft changes. Ticket 09 proved this for the filters only.
- [ ] The library links hand out single values. A row shows that a typed letter does not redraw a closed Add From Library dialog.
- [ ] Rows for Effects in both layouts: one typed letter redraws the detail, the list, the history pill, and the save status when its state changes. An open Test Bench and a running search may redraw too.
- [ ] Typing the world's name redraws the app bar.
- [ ] A save redraws only the save status, and the history pill when its state changes. Ticket 04's row covers only the fade after a save.
- [ ] Rows that ticket 05 left out: new findings with the Test Bench embedded, the counted Test Bench panel on mobile, and the tour's Next, which saves first.
- [ ] The redraw test counts the desktop footer.
- [ ] A write to a list that the open tab does not show redraws only the history pill, and the save status when its state changes.
- [ ] A changelog fragment says what an author notices.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
- [ ] The Landed section gives the `typing` step of the editor-speed harness for the base and the branch at 6x.

For you: In a large world, type a long description in Effects. The letters should keep up with you.
