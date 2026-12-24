# 02: World Doctor Counts Script Uses

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec fixes the rule by name and the message, and lists one row for each script form.

**What to build:** Fix keeps a Placeholder that a script names. When a script can read any Placeholder, the finding stays, says which script, and offers no Fix (Q6, Q10, D4, D5). Fix also clears an unused Placeholder that an item owns.

The script test is new. It does not use the rename offer's reader (spec, World Doctor).

- [x] A literal name taken from any Placeholder map protects every Placeholder with that name. One row for each way to reach a map that the spec lists for D4. *Checked:* Tests: `placeholderScriptUses.test.ts`, "takes a literal name through …".
- [x] A computed key, a loop, a stored map, an unpacked map, a map passed to a function, and a variable with the map's name each withhold Fix. A computed key on stats does not. *Checked:* Tests: `placeholderScriptUses.test.ts`, "can read any placeholder through …" and "reads no placeholder through a computed key on stats".
- [x] One row for each script box in D4: world, stat, trait, item, Effect, Skill, World Tool, stat Link and trait Link. One row has a gated owner and one has a switched-off Tool. *Checked:* Tests: `rules.scriptUses.test.ts`, one row for each box. The gated owner is a stat; the Tool is one that no prompt offers. Stranded Links have their own rows.
- [x] A Placeholder's name in a comment or in plain script text does not count. *Checked:* Tests: the comment and plain-text rows in both new test files.
- [x] When Fix is withheld, the finding shows the spec's line with the scripts' names, in every UI language. Fix All leaves the rule out. *Checked:* Tests: the `fixOff` rows, and one view test in `IssuesInstrument.sources.test.tsx`. The key is in en, de, es and ru. A withheld rule has `fixable: false`, so its row has no Fix or Fix All.
- [x] A pinned Placeholder that a script names raises no "pinned but in no text" warning. *Checked:* Test: `rules.scriptUses.test.ts`, the pinned warning row.
- [x] Fix deletes an unused Placeholder from each list that can hold it: the world's, an entity's, an item's and a dictionary's. The finding is gone afterwards. *Checked:* Tests: "deletes an unused placeholder from …", one row for each list.
- [x] A script that does not parse withholds Fix. *Checked:* Test: "withholds Fix for a script that does not parse".
- [x] The other Fixes that write Placeholders back also save an item's list, with one test. *Checked:* Test: "saves an item’s list from the self-pin Fix".
- [x] The Landed section lists each finding that changed in the bundled worlds, and the time of the script pass on the largest one. *Checked:* See Landed.
- [x] Docs: the Test Bench page says that a script use counts, and when Fix is off. One changelog fragment. *Checked:* Read the diff: `docs/Test-Bench.md` and `docs-internal/changelog.d/chip-fields-script-uses.md`.

For you: read a Placeholder only from a script, then open World Doctor. It is not listed as unused.

## Landed

A temporary test ran World Doctor on each bundled world with the base rules and with the new rules. No Placeholder finding changed. The script pass took 1.8 ms on the world with the most script text (`emberwatch.json`, 8 scripts). The slowest world was `rampage.json` at 3.1 ms. It reads `Last Sighting`, `Pursuit Roads` and `Top Stories`.

Review added: a map unpacked by a bracket key, a name written after a computed key, and stored scripts on a Link whose original is gone (spec session ruling, now in D4).

Each new guard was broken once, and a test failed each time.

**Not verified**

- The app was not opened in a browser. The view test covers the "Fix is off" line.
- A map key spelled with a string escape (`owner["place\x68olders"]`) is not read as the map.
- The German, Spanish and Russian lines are drafts.

**For you**

- read a Placeholder only from a script, then open World Doctor. It is not listed as unused.
