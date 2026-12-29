# 06: First Split Tabs

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: D11 settles the design; these three adapters hold no state of their own, so they set the pattern for tickets 07 to 09.

**What to build:** Entities, Effects and Skills run only while their tab is open, as a list half and a detail half (spec, D11). A new always-mounted part checks every tab's selection after each commit. The author sees the same tabs and selections.

- [ ] Tests for two risky spots pass before the code moves: an item deleted while its tab is hidden clears its selection, and a placeholder moved between owners while it is selected stays selected.
- [ ] Each of the three adapters has a list half and a detail half, and neither runs while its tab is hidden. The composed form stays for the library editors.
- [ ] Each tab has one file that holds two pure rules: whether a selection is still valid, and what replaces it. All 14 tabs get their file here; the 11 unsplit tabs keep today's check in theirs.
- [ ] One always-mounted part applies the rules in an effect after the commit, never inside a store write.
- [ ] History and jumps ask about a hidden tab through the same rules.
- [ ] Each confirm dialog of these tabs is its own part and reads the item when it opens.
- [ ] Rows for the three tabs in both layouts: fold a group, select another item, change a sub-tab, open the tab for the first time, open it again.
- [ ] A changelog fragment says what an author notices.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).

For you: In a large world, click between Entities, Effects and Skills. Each should open faster than before, with its selection and folds kept.
