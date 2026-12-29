# 08: Split Dictionaries, Placeholders, Tools, Openings and Options

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a repeat of ticket 06's pattern on five tabs; the spec settles the two exceptions, the Tool draft and the Openings fallback (D11).

**What to build:** Dictionaries, Placeholders, Tools, Openings and Options run only while their tab is open, in the form that ticket 06 set (spec, D11).

- [ ] A test for the risky spot passes before the code moves: an unsaved Tool draft survives a tab change and an edit elsewhere, and stays selected.
- [ ] Each of the five adapters has a list half and a detail half, and neither runs while its tab is hidden.
- [ ] The Tool draft lives in the Editor View Store, and the Tools rule counts it as a valid selection.
- [ ] The Openings rule falls back to This World.
- [ ] Each tab's rule file holds its own rule instead of the interim check.
- [ ] The Landed section lists every state in the five adapters and says where it went (D3).
- [ ] Rows for the five tabs in both layouts: fold a group where the tab has one, select another item, open the tab for the first time, open it again.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).

For you: Start a new Tool, leave the tab without saving, edit something else, and come back. The draft should be there.
