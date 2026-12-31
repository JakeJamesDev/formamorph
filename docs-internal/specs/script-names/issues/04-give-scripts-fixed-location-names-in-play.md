# 04: Give Scripts Fixed Location Names in Play

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The save and world shapes stay, and the editor and Test Code already show the wanted result.
Spec: `docs-internal/specs/script-names/spec.md` (Location names in play; Q13; story 38)

## What to build

A script reaches a location by its fixed name in play, as it does in the editor and in Test Code. With a location named "{Town} Gate", `location.move("Town Gate")` works in play. Today only the rolled name works, such as "Oakham Gate".

- The fixed name is the map key, `location.name`, each member that holds a location's name, and what each call takes. This covers scripts at every timing, scripts in items, Effects and Skills, World Tools, and the state that a later script in the same turn reads.
- What the player and the AI read does not change. A location's description keeps its rolled text in scripts.
- A move by a script still reaches the right location, and the story, the map and the AI Context show the rolled name.

The fault is in v3.12.0, so the changelog entry is a Fixed line. It says that a script with the rolled name stops matching, and that a script that shows `location.name` shows the fixed name. The Scripts Reference says which name a script uses and how to get the rolled text.

Leave the names that the player reads alone. They come from the same resolved list today.

## Acceptance criteria

- [x] With a Placeholder Chip in a location's name, one script gives the same result in Test Code and in play: it moves by the fixed name and reads the name back. (Play: `turnLandingActions.test.ts`, which moves by the fixed name and reads it back. Test Code already passed the authored list.)
- [x] `locations["Town Gate"]`, `exits`, `parent`, `children`, an item's location and a diary's known places all use the fixed name. (`sandboxSnapshot.locationLinks.test.ts`, "reads the fixed name everywhere a script reads a location’s name".)
- [x] After that move, the player's location shows the rolled name, and so does the next request to the AI. (The wiring test reads "Millford Gate" as the player’s location. Requests read the same resolved list, which did not change.)
- [x] A second script in the same turn reads the fixed name of the new location. (The wiring test’s second Before the AI script.)
- [x] A World Option or a pin that changes the roll does not change the name that a script uses. (A pin in the wiring test. A World Option cannot reach the name, because scripts read it before any roll.)
- [x] A world without such a location gives the same script results and the same requests as before. (A name with no chip passes through unchanged. The affected node tests are green.)
- [x] A Formaquestion Tool in play still reads a location by the name that the player sees, and never the fixed name. (Same test file, "reads the name the player sees in a Formaquestion Tool".)

For you: a world where a script writes `location.name` into its text. The player now reads the fixed name there. Check that the changelog line prepares authors for it.

## Landed

Play passed scripts the resolved location list, so a chip in a name had already rolled. Scripts now build their places from the authored list. The player's own place takes its authored name even when a gate has turned it off.

**Not verified**

- No single test runs one script in both Test Code and play.
- No test asserts the text of the next AI request after a script's move.
- No check in the running app.

**For you:** a world where a script writes `location.name` into its text. The player now reads the fixed name there. Check that the changelog line prepares authors for it.

**Mutation check**

- M1, `scriptLanding.ts`, the current location passed to scripts: no test read its name through the assembler. "reads the fixed name of the player’s place after a gate turns it off" now fails under that fault.
