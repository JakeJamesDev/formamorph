# 01: Show Which Entry a Script Reads When Names Are Shared

Status: ready-for-human
Blocked by: script-names/02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles which entry each form reads, and a test compares the lookup with the sandbox.
Spec: `docs-internal/specs/script-name-cards/spec.md` (Where a name comes from; Which card a name gets; The entry play reads; Q3, Q5, Q7, Q16, Q19; stories 25, 26, 27 and 35)

## What to build

Two traits are named Brave. The card of `traits.Brave` describes the one that the script reads, and a row says **Same Name: 2 traits**. Find All Uses on that trait lists the line, and Find All Uses on the other one does not.

This ticket covers map keys of the six kinds that have cards today: stats, traits, placeholders, entities, dictionaries and locations. 02 to 04 add the new kinds. 05 adds text.

- One lookup goes from a map key to the entry that play reads. The form decides: `locations.Cellar` reads the later Cellar, and today its card shows the first one. An enabled dictionary entry wins over a disabled one.
- **`script-names` 07 waits for this lookup and uses it.** Its 03 and 06 can run at the same time as this ticket. 03 changes the names module and the shared table, and 06 changes the renames, which read the path walk. Expect a rebase on them.
- Placeholders inside an owner or another placeholder follow the same rule. The shared path walk takes the first of two children today, and the sandbox takes the later. Correct the walk itself, because warnings and renames use it too.
- When only play can decide, the card shows only the signature and the **Same Name** row. It has no details and no links. Find All Uses lists the line for each entry. The cases are in the spec, under "Which card a name gets".
- The row counts inside one list. Two owners' stats with one name are no clash. A Blueprint and its links count as one entry. A disabled dictionary entry counts.
- A location that the world does not have gets no card. An id gets one only where play accepts an id.

The names come from the `script-names` module. The card model gains no reader of its own.

The Design System page of the code card gains the **Same Name** row and the clash card, in its text and in its showcase.

## Acceptance criteria

- [x] For each of the six kinds, a test runs two entries of one name in the sandbox, and the card describes the entry that the script reads. The cases include an owner's placeholders, a placeholder inside another one, and a dictionary with a disabled entry. — `codeCards.sameName.test.ts`: "is the $kind the sandbox reads", with owner, nested and disabled-entry cases.
- [x] Each of those cards has the **Same Name** row with the right count. A name that no other entry has shows no row. — `codeCards.sameName.test.ts`: the same cases, and "shows no row where no other entry has the name".
- [x] A stat of Mara and a stat of Tom with one name show no row on `entities.Mara.stats`. — `codeCards.sameName.test.ts`: "none across two owners’ stats".
- [x] With two stats named Health, where the later one has an Enabled requirement, `stats.Health` shows only the clash. Find All Uses on either one lists the line. The same holds for two entities named Mara where the earlier one can be the persona. — `codeCards.sameName.test.ts`: "a name only play can decide" and "lists a line as a use of each entry".
- [x] A later entity or location with an Enabled requirement, a location below one that has it, and a later entity that is only a persona each show only the clash. A later entry without such setup shows its details. — `codeCards.sameName.test.ts`: the six "shows the signature and the row only" cases.
- [x] With two locations named Cellar, Find All Uses lists `locations.Cellar` for the later one only. — `codeCards.sameName.test.ts`: "lists a line as a use of the later of two only".
- [x] `locations.Celar` has no card, and neither has `locations["<an id>"]`. — `codeCards.sameName.test.ts`: "has no card for %s".
- [x] A screen reader hears the **Same Name** row with the other rows. — Read in `codeCardView.ts`: the card announces every row. No screen reader run.
- [x] The row is in all four language catalogs. — The four `game.json` files, and typecheck.
- [x] Frames of the row and of the clash card from the showcase: `.scratch/frames/same-name-dark.png` and `.scratch/frames/same-name-light.png`, desktop width. — Both frames read from the showcase: `.scratch/script-name-cards-01/frames/`.

## Landed

**Not verified**

- No screen reader run. The **Same Name** row uses the same path as the other rows.
- No live code editor run. The frames come from the Design System showcase.

**For you**

- A name behind an entity (`entities.Mara.stats.Health`) reads the later Mara and shows no clash, also where play decides `entities.Mara`.
- A dictionary that the player can turn off at world entry is no clash. The card reads the authored setting.
- How it looks: `#dev?modal=designSystem&tab=code-card`, samples **Same Name** and **Name Clash**.
- For `script-names` 07: from a map key, call `codeCard(code, pos, options)`. `card.item` is the entry that play reads. `card.playDecides` holds every candidate instead where only play decides. Records from `options.lookup` carry `sameName`. `lookup.location(key, true)` reads a `locations` key.

**Mutation check**

- M1 same-behavior: a card reaches this line only with a placeholder record, so the walk, the name and the placeholders always exist.
- M2 test: lists a line as a use of each entry
- M6 test: has no record and no card for an entity the world lacks
- M7 same-behavior: an unlisted placeholder name gets no card before the lookup runs.
