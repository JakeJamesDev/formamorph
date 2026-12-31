# 04: Give Scripts Fixed Location Names in Play

Status: ready-for-agent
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

- [ ] With a Placeholder Chip in a location's name, one script gives the same result in Test Code and in play: it moves by the fixed name and reads the name back.
- [ ] `locations["Town Gate"]`, `exits`, `parent`, `children`, an item's location and a diary's known places all use the fixed name.
- [ ] After that move, the player's location shows the rolled name, and so does the next request to the AI.
- [ ] A second script in the same turn reads the fixed name of the new location.
- [ ] A World Option or a pin that changes the roll does not change the name that a script uses.
- [ ] A world without such a location gives the same script results and the same requests as before.

For you: a world where a script writes `location.name` into its text. The player now reads the fixed name there. Check that the changelog line prepares authors for it.
