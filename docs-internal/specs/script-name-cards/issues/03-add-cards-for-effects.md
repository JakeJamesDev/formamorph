# 03: Add Cards for Effects

Status: ready-for-agent
Blocked by: 02 — Add Cards for World Options and Currencies
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec lists each row, 02 is the example, and the in-app help already works out who gives an Effect.
Spec: `docs-internal/specs/script-name-cards/spec.md` (The rows; `self`; Q6, Q8, Q9; stories 1 to 5, 36 and 37)

## What to build

Pointing at `effects.Poisoned` shows how long it lasts, what happens when it is applied again, what it changes, and what gives it. In Poisoned's own script, `self` shows the same facts.

- The rows come from the spec's table. **Duration** always shows.
- The last row is **Comes From**. It lists the items, Skills and traits that give the Effect, each with its kind, such as "Item Venom Vial". A trait that a character owns or links names the character too. Scripts are not in it.
- The facts for that row come from the code that the in-app help uses, so the two agree. Share the facts and not the sentences, because the help text is fixed English and the card is translated. 04 needs the same facts for items and Skills, so put them where both can read them.
- In an Effect's script, the `self` card keeps its general line. It gains the Effect's description, rows, Open and Find All Uses. The editor and Find All Uses must both know which record the script belongs to. Today they pass a blank one. Build this for a held script in general, because 04 uses it for items and Skills. `script-names` 06 gives these scripts the name of `self` for `self.placeholders`. Look on main first, and build on that when it is there.
- Open, Find All Uses, the suggestion list and the **Same Name** row work as in 02.

Effect tags, such as `removeEffects("poison")`, get no card. Text such as `effect.name === "Poisoned"` waits for 05.

## Acceptance criteria

- [ ] An Effect with every row set shows each row of the spec's table, in order. An Effect at its defaults shows **Duration** only.
- [ ] When Applied Again shows the copy limit, and it is left out at Refresh.
- [ ] **Comes From** lists an item, a Skill, a world trait and a trait that a character owns. For one world with all four, a test asserts that the help names the same ones.
- [ ] A list of more than 12 sources ends with "and N more".
- [ ] `self` in an Effect's script shows that Effect's details. Find All Uses on the Effect lists its `self` lines, and not those of another Effect.
- [ ] Open selects the Effect on its tab.
- [ ] The shared table's map-key cells for Effects are filled for Find All Uses.
- [ ] Every new label is in all four language catalogs.
- [ ] Frames of the full card: `.scratch/frames/effect-card-dark.png` and `.scratch/frames/effect-card-light.png` at desktop width, and `.scratch/frames/effect-card-mobile.png` at mobile width.
