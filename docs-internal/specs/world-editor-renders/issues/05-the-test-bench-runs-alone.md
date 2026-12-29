# 05: The Test Bench Runs Alone

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: Default rule: the spec names the split between the run and its views (D10); no rule or finding of the Test Bench changes.

**What to build:** The Test Bench's checks run in an always-mounted part that draws nothing. The Test Bench panel, its badge, the layout and the Media tab's size read only the values they show (spec, D10). The Authoring Tour takes the same form: its host draws nothing, and its parts read single values.

- [x] Findings, the badge count, the docked or embedded layout and the publish size are separate values in the Editor View Store.
- [x] The badge count stays correct while the Test Bench is closed.
- [x] The Test Bench reads the selected location when it opens; a later selection does not redraw it.
- [x] The interim Test Bench provider and the interim tour context from ticket 04 are gone. Each tour value that a part shows is a separate value in the Editor View Store. The tour host's whole-world read stays until ticket 11.
- [x] Rows for both layouts: new findings redraw the Test Bench and its badge, and no other part; the next tour step redraws the tour parts and the parts that the step opens.
- [x] Every existing World Editor and panel test passes with its steps and assertions unchanged; the Landed section lists each test helper and mock that changed.
- [x] The Landed section gives each of the ten test files' times on server-pc for the base and the branch (spec, Reports).

## Landed

**What moved**

- `BenchRun` and `TourHost` draw nothing. They publish single values to the Editor View Store and register their commands.
- `OpeningPickHost` in `EditorShell.tsx` provides the Opening pick from the store.
- The publish size meter is its own part, so a new measure does not redraw the Media tab.
- New `useTouring` in `progress.ts`. A tour step no longer redraws the parts that only ask whether a tour runs.

**Beyond the ticket**

- The review found three faults, each fixed with a test that failed first:
  - A resumed tour lost to the tab the host asked for (`WorldEditor.tourStart.test.tsx`).
  - Each world edit drew the Opening pick's readers twice (`useOpeningPick.test.tsx`).
  - The flask redrew for the docked panel's list (`bench.rows.ts`).
- `GLOSSARY.md`: the Editor View Store entry now names what the Test Bench and the tour publish.

**What the rows do not cover**

- The tour rows press Previous. Next saves first, so the save parts commit more than once.
- On mobile the Test Bench panel is not counted. The row checks its text.
- The embedded placement has no row of its own.

**Test helpers and mocks that changed**

- `src/test/mediaTabBench.tsx`: passes `publishMeter` in place of `publishBytes`.
- `WorldEditor.redraws.test.tsx`: counts `TourHost`, reloads the tour records before each test, and has a new selection test.
- `shell.rows.ts`: a mode switch now redraws fewer parts. New rows in `bench.rows.ts` and `tour.rows.ts`.
- `WorldEditor.tourStart.test.tsx`: one new test.

**Ten files on server-pc** (base `2a924a3b1`, both runs at once, two workers each; 344 tests passed at the base and 345 on the branch)

| File (`WorldEditor.*`) | Base s | Branch s |
|---|---|---|
| authoringTour | 19.5 | 18.8 |
| autoSave | 15.4 | 13.9 |
| fieldIdentity | 33.0 | 31.6 |
| findFocus | 8.3 | 7.9 |
| history | 11.8 | 11.2 |
| historyFieldPulse | 16.8 | 16.7 |
| openingsTab | 18.4 | 19.7 |
| scriptSurfaces | 12.5 | 12.7 |
| scriptsTab | 28.9 | 30.5 |
| tourStart | 4.0 | 4.3 |
| **Sum** | **168.6** | **167.3** |

**Checked in the running app** (desktop width)

- New World, the Test Bench with its badge and publish size, the Media tab's size, and the tour's start, Next, Previous and end.

**Not verified**

- Mobile width in the app.
- In the app: the replace source dialogs and the Opening picker.
- The desktop shell and Android.

**For you:** Nothing you see changes. Open a world, then use the Test Bench, the Media tab and the tour once on desktop and once at mobile width.
