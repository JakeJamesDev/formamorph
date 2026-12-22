# 06: Previews and Tests Use the Story's Hour

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec names what each Sample Placement reader passes, and the test that compares the bench with the game checks the result.

**What to build:** the Test Bench, the editor's previews and Test Code place the cast where a new game does: at the story's hour, and never at a location that is off. Test Code's clock starts at the same hour (D4, Q14, Q15; spec, Places and The Test Bench).

- [ ] The Sample Placement takes the start hour and the locations that are off. It leaves those locations out by the same rule as play.
- [ ] The Test Bench's Opening Pool places the cast at each row's hour. The test that compares it with the game now includes the setups with a schedule, a Default Time and a location that is off.
- [ ] Every other reader uses the world's Default Time, else 8 AM: the bench's other tabs, the previews and Test Code. The Landed section lists each reader and what it passes.
- [ ] The fallback for a save with no stored opening placement stays at 8 AM, with a case.
- [ ] Test Code's clock on turn one starts at the Default Time. In a Night world a script reads night, and the cast stands in its night places.
- [ ] The Sample Placement keeps the first Start and the first Wander place. A case shows the known difference: an entity with two equal Starts, where the game draws its Opening and the bench does not list it.
- [ ] The bench's Opening tab says that it uses the first Start, and that chances can differ in a game for an entity with several Starts or a wandering start. It shows only when the world has such an entity with an Opening. The words follow the Writing Guide.
- [ ] A world with no Default Time and no location that is off shows the same bench, previews and Test Code results as before.
- [ ] Frames of the bench line at a realistic desktop width: `.scratch/frames/bench-first-start-dark.png` and `.scratch/frames/bench-first-start-light.png`.
- [ ] Docs in this ticket: the Test Bench page's placement lines and Opening section; the glossary's *Sample Placement*; the Scripts Guide if it names Test Code's clock. One changelog fragment.

Ticket 07 can run at the same time. This ticket edits the Test Bench page, and ticket 07 edits the World Editor Openings page.

For you: read the bench's new line in a world with a character who has two Starts. It is clear without the wiki.
