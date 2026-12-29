# 05: The Test Bench Runs Alone

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: the spec names the split between the run and its views (D10); no rule or finding of the Test Bench changes.

**What to build:** The Test Bench's checks run in an always-mounted part that draws nothing. The Test Bench panel, its badge, the layout and the Media tab's size read only the values they show (spec, D10).

- [ ] Findings, the badge count, the docked or embedded layout and the publish size are separate values in the Editor View Store.
- [ ] The badge count stays correct while the Test Bench is closed.
- [ ] The Test Bench reads the selected location when it opens; a later selection does not redraw it.
- [ ] Rows for both layouts: new findings redraw the Test Bench and its badge, and no other part.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
