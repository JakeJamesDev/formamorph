# 06: Previews and Tests Use the Story's Hour

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec names what each Sample Placement reader passes, and the test that compares the bench with the game checks the result.

**What to build:** the Test Bench, the editor's previews and Test Code place the cast where a new game does: at the story's hour, and never at a location that is off. Test Code's clock starts at the same hour (D4, Q14, Q15; spec, Places and The Test Bench).

- [x] The Sample Placement takes the start hour and the locations that are off. It leaves those locations out by the same rule as play. *(`entityPlaces.startHour.test.ts`; both paths use `withoutOffLocations`.)*
- [x] The Test Bench's Opening Pool places the cast at each row's hour. The test that compares it with the game now includes the setups with a schedule, a Default Time and a location that is off. *(`testBench/opening.newGame.test.ts`, `nightRows`.)*
- [x] Every other reader uses the world's Default Time, else 8 AM: the bench's other tabs, the previews and Test Code. The Landed section lists each reader and what it passes. *(Readers table in `entityPlaces.startHour.test.ts`.)*
- [x] The fallback for a save with no stored opening placement stays at 8 AM, with a case. *(`entityPlaces.startHour.test.ts`.)*
- [x] Test Code's clock on turn one starts at the Default Time. In a Night world a script reads night, and the cast stands in its night places. Every other authored run that places with the Sample Placement does the same. A run over a live playthrough keeps the live clock. The Landed section lists each run and its clock. *(Same file, Test Code case.)*
- [x] The Sample Placement keeps the first Start and the first Wander place. A case shows the known difference: an entity with two equal Starts, where the game draws its Opening and the bench does not list it. *(`opening.newGame.test.ts`.)*
- [x] The bench's Opening tab says that it uses the first Start, and that chances can differ in a game for an entity with several Starts or a wandering start. It shows only when the game can place an entity with an Others Opening where the bench does not: a Unique entity that can roll a later Start, or a Wander pick between several places at the hour of one of its own Openings. The words follow the Writing Guide. *(11-case table in `opening.newGame.test.ts`.)*
- [x] A world with no Default Time and no location that is off shows the same bench, previews and Test Code results as before. *(Existing suites pass with no changed expectation.)*
- [x] Frames of the bench line at a realistic desktop width: `.scratch/frames/bench-first-start-dark.png` and `.scratch/frames/bench-first-start-light.png`. *(1600×900, both themes.)*
- [x] Docs in this ticket: the Test Bench page's placement lines and Opening section; the glossary's *Sample Placement*; the Scripts Guide if it names Test Code's clock. One changelog fragment. *(The Scripts Guide does not name the clock.)*

Ticket 07 can run at the same time. This ticket edits the Test Bench page, and ticket 07 edits the World Editor Openings page.

For you: read the bench's new line in a world with a character who has two Starts. It is clear without the wiki.

## Landed

**What each reader passes**

| Reader | Hour | Locations off |
|---|---|---|
| Opening Pool rows | the row's Opening Time, else Default Time, else 8 AM | the row's gates |
| Opening tab first prompt, AI Context, Skills | Default Time, else 8 AM | gates under the lens picks |
| Previews, script hover card, Test Code, script check, Tool try and editor snapshots | Default Time, else 8 AM | gates under default picks |
| Save with no stored opening placement | 8 AM | none |

**The clock of each run**

| Run | Clock |
|---|---|
| Test Code and Test Bench script runs, Tool try, sample and editor snapshots | Default Time calendar |
| Live playthrough, placed or not | the live clock, as before |
| World with no Default Time | as before |

A live run with nobody placed places the cast at the Default Time and keeps the live clock.

**Review:** Two reviews ran. They found two readers that missed off locations (AI Context and Skills, and the lens in authored scenes), and copy that was wrong for Generic entities. All three are fixed. Left as they are: `authoringFoldOf` computes off locations itself, because the shared helper adds a file to the type-closure manifests.

**Export shape:** no change.

**Frames:** [dark](../../../../.scratch/opening-setup-06/frames/bench-first-start-dark.png), [light](../../../../.scratch/opening-setup-06/frames/bench-first-start-light.png)

**Not verified**

- The new line is in English only.
- The line in a real world, outside the fixture.

**For you:** read the bench's new line in a world with a character who has two Starts. It is clear without the wiki.
