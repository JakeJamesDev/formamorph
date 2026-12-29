# 07: Split Stats, Traits, Items and Locations

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: a repeat of ticket 06's pattern on four tree tabs; no decision is open.

**What to build:** Stats, Traits, Items and Locations run only while their tab is open, in the form that ticket 06 set (spec, D11).

- [ ] Each of the four adapters has a list half and a detail half, and neither runs while its tab is hidden.
- [ ] The Landed section lists every state in the four adapters and says where it went (D3).
- [ ] The Locations view and its canvas come back as the author left them.
- [ ] Each tab's rule file holds its own rule instead of the interim check.
- [ ] Each confirm dialog of these tabs is its own part.
- [ ] Rows for the four tabs in both layouts: fold a group, select another item, change a sub-tab, open the tab for the first time, open it again.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
