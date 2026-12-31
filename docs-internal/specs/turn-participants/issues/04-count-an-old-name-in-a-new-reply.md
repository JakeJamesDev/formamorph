# 04: Count an Old Name in a New Reply

Status: ready-for-human
Blocked by: 02 — Record Character Ids on Each Turn
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: the save shape and the prompts do not change, and the spec settles each case. The reading of a reply already takes the names from earlier in the same turn, which is the in-repo example.
Spec: `docs-internal/specs/turn-participants/spec.md` (Old names in a new reply; Q3, Q13)

## What to build

Grumald is now Vexora, and the AI still writes "Grumald" in a new reply. The turn counts Vexora. She stays In Scene and gets her diary entry, and nobody is added.

- The reading of a reply takes the old names that the turns' maps give, beside the names from earlier in the same turn. This covers the live turn, the planner's cast, an edited story and the re-rolls. An edited story takes no earlier names today.
- An old name that another character has now means that character.
- A longer spelling follows the rule for current names. An old name made only of everyday words counts only as the whole name.
- A script's `discover` finds a character by its old name too.
- The turn stores the current name and the character's id.
- Ticket 02 leaves one marked place where a participant name outside its turn's map skips the old names. Turn the old names on there.

Not here: a deleted character's name in a new reply (05). Do not change the load, which ticket 03 owns and can change at the same time. What the AI reads does not change (Q4).

The current test that leaves an old name to a new character of a later turn now expects the reverse, for "Grumald" and "Grumald Stone". Q3 is the reason. Name this in the landing message.

## Acceptance criteria

- [x] After a rename in the World Editor, a reply with only the old name counts the renamed character. It is In Scene, gets its diary entry, and nobody is described or added. The same holds for a rename by an Option.
  - `src/lib/gameActions/worldEdits.test.ts`, "an old name in a new reply": "counts the renamed character" (World Editor). Option renames: `GameViewer.renames.test.tsx`.
- [x] When another character has the old name now, the reply counts that character only.
  - `src/lib/gameActions/worldEdits.test.ts`, "an old name in a new reply": "counts whoever has the name now".
- [x] When two characters had the name before, the one from the latest turn counts.
  - `src/lib/oldNames.test.ts`: "give a name to the character the latest turn gave it to".
- [x] "Grumald Stone" counts as the renamed Grumald.
  - `src/lib/gameActions/worldEdits.test.ts`, "an old name in a new reply": "counts the renamed character: Grumald Stone".
- [x] A stored shorter spelling with no id, such as "Vorn" for "Captain Vorn", stays that character after a rename and is not due for a description. Ticket 02 left this open.
  - `src/lib/turnNameLookup.test.ts`: the "Vorn" case and "takes the old names for a stored name". A name with an id in the cast is not due.
- [x] After "Guard" is renamed to Ilsa, "Guard Vorn" is a new character and does not count Ilsa. "Guard" alone counts Ilsa.
  - `src/lib/gameActions/worldEdits.test.ts`, "an old name in a new reply": "leaves a longer name of everyday words"; `GameViewer.renames.test.tsx`: "a new character with a longer name".
- [x] A planner that casts the old name puts the renamed character on screen once, under its current name.
  - `src/lib/gameActions/worldEdits.test.ts`, "an old name in a new reply": "puts the renamed character on screen once".
- [x] An edit of the story that uses the old name counts the renamed character. So does each re-roll.
  - `src/lib/gameActions/worldEdits.test.ts`, "an old name in a new reply": the edit and re-roll cases. **Exception:** a re-roll of the only turn that gave the old name does not find it (05 owns this).
- [x] A script that calls `discover` with the old name adds nobody.
  - `src/lib/gameActions/worldEdits.test.ts`, "an old name in a new reply": "adds nobody when a script discovers it".
- [x] The narration request of a turn after a rename is byte-equal before and after this change.
  - A temporary test captured the request with the base sources and with the new sources: equal, 4136 bytes. It is not committed.

## Landed

**Where the reading takes the old names in (ticket 05).** `oldNamesOf` in `src/lib/oldNames.ts` builds them from `savedIdsOf(history).given`.

- `rowsIn(text)` gives the cast rows under old names. `readNarration` and `readEditedNarration` take them as `old`; so do the live list, the visitor pull and `meetNamed`.
- `nameNow` maps the planner's cast. `holds` stops a script's `discover`.
- A name that means a character now, the same or a looser spelling, is not an old name.
- `before` in `oldNamesOf` keeps only held ids. That filter is where a deleted name drops out.

**Which request changes (Q4, spec session ruling).** Only in staged planning, when the planner casts an old name. The character pass and the storyboard then take the renamed character under its current name. The narration request is unchanged when nobody casts or writes an old name.

**Changed tests (Q3).**

- "leaves an old name to a new character of a later turn" now expects the renamed character, for "Grumald" and "Grumald Stone".
- "stays out of the story of a new character who took the name" became two tests. A rename no longer frees a name, so the new character is now "Guard Vorn" (Q13).

**Changelog wording for the close.** No fragment, as the spec session ruled. Ticket 02's two lines become:

- **Describe New Characters no longer adds an entity again after you rename or delete it in the World Editor.** A rename by a script, a World Option or a placeholder pin counts too. World Editor changes count for turns you play in this version. A duplicate already in your save stays until you delete it.
- **An entity you rename during play or in the World Editor keeps its diary and stays In Scene.** New replies with the old name count it too. An entity you delete and build again under the same name gets its turns and diary back. **Regenerate**, scene images and stat re-rolls find those turns.

**Not verified**

- Known gap: a narration re-roll of the only turn that gave the old name reads it as a new name. Ticket 05 owns it.
- No real-model run and no UI check by eye.
- A script's `discover` preview between scripts (`chainedWorld.ts`) does not skip old names.

**For you**

- Ticket 03 also edits `turnParticipantsFrom.ts` and `turnActions.ts`.
- The review named two cleanups that are not done: `former` and `old` travel together, and two places build `oldNamesOf` the same way.

**Mutation check.** 28 lines, 25 caught, 3 findings.

- `turnParticipantsFrom.ts` (mentions or stored meaning): the choice is ticket 02's.
- `turnActions.ts` (`turnLocation ?? currentLocation`): the expression is older. The old-name rows on that line now have a test.
- `turnTransport.ts` (`former.characters ?? []`): older code. The old-name rows on that line now have a test.
- The review fixes landed after this check. The two `meetNamed` lines went red by hand when broken.
