# 05: The Test Bench Runs Alone

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: the spec names the split between the run and its views (D10); no rule or finding of the Test Bench changes.

**What to build:** The Test Bench's checks run in an always-mounted part that draws nothing. The Test Bench panel, its badge, the layout and the Media tab's size read only the values they show (spec, D10). The Authoring Tour takes the same form: its host draws nothing, and its parts read single values.

- [ ] Findings, the badge count, the docked or embedded layout and the publish size are separate values in the Editor View Store.
- [ ] The badge count stays correct while the Test Bench is closed.
- [ ] The Test Bench reads the selected location when it opens; a later selection does not redraw it.
- [ ] The interim Test Bench provider and the interim tour context from ticket 04 are gone. Each tour value that a part shows is a separate value in the Editor View Store. The tour host's whole-world read stays until ticket 11.
- [ ] Rows for both layouts: new findings redraw the Test Bench and its badge, and no other part; the next tour step redraws the tour parts and the parts that the step opens.
- [ ] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [ ] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).
