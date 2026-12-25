# 03: World Doctor Counts Every Pin

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The shared Pin rows exist, and the spec fixes the wording of the warning.

**What to build:** Any Pin protects a Placeholder from Fix. The "pinned but in no text" warning names what pins it, whatever the kind, and opens on that source (Q5).

- [x] The Pin test reads the Pin rows that the other Pin rules share. *Checked:* `pinUsesOf` and `pinRowsOf` share the `allPinRowsOf` walk.
- [x] One row for each kind of Pin in the shared world: trait, trait Link, location, stat band, stat Link band, Placeholder value and World Option. Fix keeps each Placeholder. *Checked:* "keeps the placeholder of every kind of pin through Fix" (chipFieldWorld).
- [x] A Pin on a stat Link whose original stat is gone still protects its Placeholder. Ticket 01 found that no rule reads it today. *Checked:* "keeps a placeholder that a stat Link band / trait Link pins after the original is gone".
- [x] A Placeholder that only a Pin holds gets the warning, not the unused finding. The message names each source, and a click on a source opens it. *Checked:* item id and section tests, and a code trace of each target. Not clicked in the app.
- [x] A source that pins two such Placeholders still says which one each entry is about. *Checked:* "gives two sources on one record a single entry" and "labels a trait with every flagged placeholder".
- [x] The summary and message use the spec's wording, in every UI language. *Checked:* en matches the spec text; de, es, ru updated; `catalogTools.test.ts` passes.
- [x] An empty Pin row still counts as no Pin. *Checked:* "does not count a pin row that names no placeholder".
- [x] The Landed section lists each finding that changed in the bundled worlds. *Checked:* listed below.
- [x] Docs: the Test Bench page, where it describes these findings. One changelog fragment. *Checked:* `docs/Test-Bench.md` and `changelog.d/chip-fields-03.md`.

For you: pin a Placeholder on a location and place it in no text. Read the warning and click its source.

## Landed

**Bundled worlds:** no finding changed. The eight worlds have no `placeholder-*` finding before or after.

**Not verified**
- No click was tried in the running app.

**For you**
- Pin a Placeholder on a location and place it in no text. Read the warning and click its source.

**Notes**
- A Pin on a working trait Link opens the Link's row on the Traits tab.
- A Chip in the text of a Pin row with no Placeholder chosen still counts as a use, as before (D2).
