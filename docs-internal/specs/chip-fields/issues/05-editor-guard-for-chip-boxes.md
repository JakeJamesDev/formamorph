# 05: Editor Guard for Chip Boxes

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. It extends the existing field identity test, and the spec fixes the method.

**What to build:** A test that fails when a Chip box in the World Editor and the field table disagree, so a new Chip box cannot be forgotten (Q11, story 31; spec, The editor guard).

- [x] The test opens the shared world and visits every panel and tab, as the field identity test does. *(Both use one walker. A test fails if a section tab has no panel.)*
- [x] It puts a Chip in each text box and finds the Chip boxes by what they show. Each box's frame names its field. *(The guard inserts through the palette and counts what each box shows.)*
- [x] The found set matches the field table in both directions. D3's old description is the one exception. *(One test per panel; one test that every listed field has a panel.)*
- [x] The boxes that need a state are all visited: a location with a Lock, an entity's own traits and stats, a linked stat, a Copy, and a regex entry. *(Panel list in the test. Multiline values, a second Routine, an item State, a script Tool, slots, a Body and each Option type are visited too.)*
- [x] A failure names the field and the panel. *(Seen in the mutation failures.)*
- [x] A Chip box with no frame fails the test. When the test finds one, this ticket gives that box its frame. *(Removed a frame in the Dictionary panel; the guard failed. No shipped box needed one.)*
- [x] The Landed section gives the test's own time. When it is long, split it by panel. *(Below.)*

A mismatch between the editor and the spec's table is an intent question for the spec session. Do not change the table to make the test pass.

## Landed

The guard is in `src/views/WorldEditor.fieldIdentity.test.tsx`.

It found one mismatch. A read-only chip box still claimed the palette, so a click put a Chip in a linked trait's Name. `ChipInput` now mounts the insert target only when editable.

**Proof that it fails.** Each change turned its own test red:

- An item field removed from the table.
- A frame removed from a Dictionary box.
- Regex keyword boxes given Chips.
- A Pin value box given Chips.
- The stat band row box refusing Chips.
- The Multiline value box refusing Chips.
- For the fix: the new `ChipInput` test failed without it.

**Time.** The guard takes about 45 s, one test per panel. The slowest are Entities (3.8 s), Overview (2.8 s), an entity's own trait (2.7 s) and a trait group (2.4 s). Most are under 2 s.

**Not verified**

- The read-only fix in the running app. jsdom only.
- The map's connection inspector. It shares its fields with the Locations panel.
- A box that appears only after a second click inside a tab, other than the cases listed above.

**For you**

- Nothing.
