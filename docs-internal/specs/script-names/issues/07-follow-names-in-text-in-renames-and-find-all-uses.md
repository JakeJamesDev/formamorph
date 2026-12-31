# 07: Follow Names in Text in Renames and Find All Uses

Status: ready-for-agent
Blocked by: 03, 06, script-name-cards/01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. 06 sets the owner rule and the check list, and 03 names the text. This ticket joins them.
Spec: `docs-internal/specs/script-names/spec.md` (The forms of a Script Name; Renames; Find All Uses; Q4, Q8; stories 11 to 14, 17, 29 and 30)

## What to build

Renaming a location updates every form that names it: `entities.Mira.move("Cellar")`, `items.Torch.give("Cellar")`, `location.name === "Cellar"` and a `switch` case. Find All Uses lists the same lines.

- Renames read text in calls, assignments and comparisons from the module, for every kind that has a rename today.
- Compared text changes when only the renamed entry has that name. Otherwise it goes on the check list. A Blueprint and its links count as one entry.
- A name that an entity and a location share is a shared name in a call that accepts both.
- A rename leaves an id, text of an unknown kind and plain text alone.
- Find All Uses reads the module for the kinds that have it today, in every form. It gains the text forms in this same ticket, so that its list and a rename agree.
- One difference is the user's ruling in `script-name-cards` (its Q16): with a shared name, Find All Uses lists a map key only for the entry that the script reads. When only play can decide which entry a map key reads, the line counts for each entry (its Q19). The lookup of `script-name-cards/01` says when that is so. The cases are in that spec, under "Which card a name gets". Compared text counts for every entry it fits. A rename lists the line for both.
- Find All Uses also gives no answer yet for `self.placeholders` in an item, Effect or Skill script, or for `e.traits.Brave` with an entity that the code does not name. 06 taught renames both. Add them, for stats, traits and placeholders. An unnamed entity counts for each entry of that name.
- **This ticket owns the lookup from a name in text to the entries it fits.** It takes every kind in the spec, Items, Currencies, Bodies and Slots included. Their renames stay in 08. The cards on text in `script-name-cards` use it.
- The lookup from a map key to the entry that a script reads belongs to ticket 01 of `script-name-cards`. It is on main before this ticket starts. Use it here.
- The old rename readers for `location.move`, media, Layer and Opening names go away.

The Skills guide loses the sentence that `skill.name === "Mend"` stays as written. The Scripts Reference gains the comparisons.

## Acceptance criteria

- [ ] A location rename updates each form of the spec's table that can name a location.
- [ ] A rename updates `persona.skills.some((skill) => skill.name === "Mend")`, and a comparison through a variable set once.
- [ ] A rename leaves these alone: "Cellar" in a sentence, `args.x === "Cellar"` in a World Tool, the author's own variable, and an id.
- [ ] With an entity and a location both named "Vault", a rename of one lists `items.Lantern.give("Vault")` to check.
- [ ] Backtick text and text with an escaped quote keep their quotes after a rename.
- [ ] Find All Uses on a location lists every line that a rename of it changes or lists, except a map key that reads another entry of that name.
- [ ] Find All Uses lists `self.placeholders.Edge` for that item's placeholder, and `e.traits.Brave` for every trait of that name on an entity.
- [ ] When only play can decide which of two entries a map key reads, Find All Uses lists the line for each.
- [ ] The lookup from a name in text returns every entry it fits, for every kind in the spec, Items, Currencies, Bodies and Slots included.
- [ ] Media, Layer and Opening renames give the same results as before.
- [ ] Renames and Find All Uses have no "not yet" row left. A kind without Find All Uses says so in its row.
