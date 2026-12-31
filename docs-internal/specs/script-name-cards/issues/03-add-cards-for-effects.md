# 03: Add Cards for Effects

Status: ready-for-human
Blocked by: 02 — Add Cards for World Options and Currencies
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec lists each row, 02 is the example, and the in-app help already works out who gives an Effect.
Spec: `docs-internal/specs/script-name-cards/spec.md` (The rows; `self`; Q6, Q8, Q9; stories 1 to 5, 36 and 37)

## What to build

Pointing at `effects.Poisoned` shows how long it lasts, what happens when it is applied again, what it changes, and what gives it. In Poisoned's own script, `self` shows the same facts.

- The rows come from the spec's table. **Duration** always shows.
- The last row is **Comes From**. It lists the items, Skills and traits that give the Effect, each with its kind, such as "Item Venom Vial". A trait that a character owns names the character too, and so does a Link that overrides the rows that give the Effect. Scripts are not in it.
- The facts for that row come from the code that the in-app help uses, so the two agree. Share the facts and not the sentences, because the help text is fixed English and the card is translated. 04 needs the same facts for items and Skills, so put them where both can read them.
- In an Effect's script, the `self` card keeps its general line. It gains the Effect's description, rows, Open and Find All Uses. The editor and Find All Uses must both know which record the script belongs to. Today they pass a blank one. Build this for a held script in general, because 04 uses it for items and Skills. `script-names` 06 landed in d347867fe. The resolver now names `self.placeholders.Edge` in these scripts with the route `self`. Only an item holds placeholders, so 04 gives that name its card.
- Open, Find All Uses, the suggestion list and the **Same Name** row work as in 02.

Effect tags, such as `removeEffects("poison")`, get no card. Text such as `effect.name === "Poisoned"` waits for 05.

## Acceptance criteria

- [x] An Effect with every row set shows each row of the spec's table, in order. An Effect at its defaults shows **Duration** only. Evidence: `codeCards.effects.test.ts`: "shows every row in order, and the description" and "shows Duration only at its defaults".
- [x] When Applied Again shows the copy limit, and it is left out at Refresh. Evidence: `codeCards.effects.test.ts`, the same two tests.
- [x] **Comes From** lists an item, a Skill, a world trait and a trait that a character owns. For one world with all four, a test asserts that the help names the same ones. Evidence: `codeCards.effects.test.ts`: "agrees with the help about who gives it", with a Link override too.
- [x] A list of more than 12 sources ends with "and N more". Evidence: `codeCards.effects.test.ts`: "cuts a long source list".
- [x] `self` in an Effect's script shows that Effect's details. Find All Uses on the Effect lists its `self` lines, and not those of another Effect. Evidence: `codeCards.effects.test.ts`: the two tests of "self in an Effect script". `useScriptBoxContext.parity.test.tsx` covers the editor box.
- [x] Open selects the Effect on its tab. Evidence: `WorldEditor.cardOpen.test.tsx`: the "an Effect" case.
- [x] The shared table's map-key cells for Effects are filled for Find All Uses. Evidence: `scriptNames.uses.test.ts` runs both Effect rows.
- [x] Every new label is in all four language catalogs. Evidence: en, de, es and ru `game.json`.
- [x] Frames of the full card: `.scratch/frames/effect-card-dark.png` and `.scratch/frames/effect-card-light.png` at desktop width, and `.scratch/frames/effect-card-mobile.png` at mobile width. Evidence: The three files are in `.scratch/frames/`.

## Landed

**For ticket 04: the source facts and the held record**

- `src/lib/recordSources.ts`: `effectGivers(effectId, world)` returns each row that gives an Effect, as facts with no words. Add the item and Skill source facts there.
- The help (`effectFields.ts`) and the card (`sourcesOf` in `codeWorldLookup.ts`) both word those facts.
- `heldRefOf(home)` in `codeWorldLookup.ts` turns a script home into `CodeBox.held`. The editor and Find All Uses both pass it.
- `lookup.heldSelf()` answers for an Effect only. Add the `item` and `skill` records there and in `CodeHeldRecord`.
- `boxGlobal` in `codeCards.ts` lays the record over the `self` card. The record's description goes to `recordDescription`.

**Not verified**

- No live World Editor run. The frames come from the Design System showcase.
- No screen reader run.
- The mobile frame lifts the card out of the showcase panel, which is narrower than the card.
- The frames show one short **Comes From** list. No frame shows a long list or a character's trait.
- No settled timing for `WorldEditor.cardOpen.test.tsx`. The CPU was near 100%.

**For you**

- How it looks: `#dev?modal=designSystem&tab=code-card`, sample **Effect**.
- A Link that overrides a trait which no longer exists reads "Deleted trait of Mara". The ticket did not cover that case.
- The new `eslint-disable` line in `codeCards.ts` repeats the pattern of the other kinds in that switch.

**Mutation check**

- M1 test: asks the lookup about the Effect that holds it
- M2 same-behavior: only an Effect has a held record, so another home answers nothing either way.
- M3 test: asks the lookup about the Effect that holds it
- M4 test: asks the lookup about the Effect that holds it
- M5 test: words an instant duration
- M6 test: names a picked body, keeps a gone stat’s change, and leaves out other gone targets
- M7 same-behavior: without the line, the switch still returns undefined.
- M8 same-behavior: an item has no held record until ticket 04.
- M9 test: names a Link’s trait by its own name, and a deleted one as deleted
- M10 same-behavior: a Skill has no held record until ticket 04.
- M11 test: names a picked body, keeps a gone stat’s change, and leaves out other gone targets
- M12 test: names a Link’s trait by its own name, and a deleted one as deleted
- M13 test: names a Link’s trait by its own name, and a deleted one as deleted
- M14 test: names a picked body, keeps a gone stat’s change, and leaves out other gone targets
