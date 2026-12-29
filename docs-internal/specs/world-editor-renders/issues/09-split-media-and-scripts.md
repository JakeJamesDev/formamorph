# 09: Split Media and Scripts

Status: ready-for-agent
Blocked by: 07, 08
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: the spec settles each exception of these two tabs (D10, D11), and a risky-spot test covers each one first.

**What to build:** Media and Scripts run only while their tab is open. An import finishes after the author leaves Media, and a jump into Scripts opens the right view (spec, D10, D11). As these are the last two tabs, the interim host goes.

- [ ] Tests for two risky spots pass before the code moves: an import that finishes after the author leaves Media keeps its files, and a jump from another tab to a script in another Scripts view opens that view.
- [ ] Import Media runs in an always-mounted part. Its downscale prompt still shows only on the Media tab.
- [ ] The image optimize run also outlives the tab, and its progress is a value in the Editor View Store.
- [ ] The Media filter and its empty frame, the search folds, a refused script edit, the script to focus and the last shown script live in the Editor View Store.
- [ ] The Media rule reads the filter, so a blank card stays selected under No Images. A deleted image falls back to the gallery's last image, or to nothing.
- [ ] Each of the two rule files holds its own rule. No interim check is left in any tab. History and the Media rule give the same answer for a hidden Media tab, or the Landed section says why they differ.
- [ ] No toolbar runs its tab's list half a second time (spec, D11).
- [ ] The Landed section lists every state in the two adapters and says where it went (D3).
- [ ] The interim host and every hidden-tab run are gone.
- [ ] Rows for the two tabs in both layouts: fold a group, select another item, open the tab for the first time, open it again; and Find moving to a hit on another tab.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).

For you: Import several large images and switch tabs at once. The images should be in Media when you return.
