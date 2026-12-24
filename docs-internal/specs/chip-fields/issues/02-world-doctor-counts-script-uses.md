# 02: World Doctor Counts Script Uses

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec fixes the rule by name and the message, and lists one row for each script form.

**What to build:** Fix keeps a Placeholder that a script names. When a script can read any Placeholder, the finding stays, says which script, and offers no Fix (Q6, Q10, D4, D5). Fix also clears an unused Placeholder that an item owns.

The script test is new. It does not use the rename offer's reader (spec, World Doctor).

- [ ] A literal name taken from any Placeholder map protects every Placeholder with that name. One row for each way to reach a map that the spec lists for D4.
- [ ] A computed key, a loop, a stored map, an unpacked map, a map passed to a function, and a variable with the map's name each withhold Fix. A computed key on stats does not.
- [ ] One row for each script box in D4: world, stat, trait, item, Effect, Skill, World Tool, stat Link and trait Link. One row has a gated owner and one has a switched-off Tool.
- [ ] A Placeholder's name in a comment or in plain script text does not count.
- [ ] When Fix is withheld, the finding shows the spec's line with the scripts' names, in every UI language. Fix All leaves the rule out.
- [ ] A pinned Placeholder that a script names raises no "pinned but in no text" warning.
- [ ] Fix deletes an unused Placeholder from each list that can hold it: the world's, an entity's, an item's and a dictionary's. The finding is gone afterwards.
- [ ] A script that does not parse withholds Fix.
- [ ] The other Fixes that write Placeholders back also save an item's list, with one test.
- [ ] The Landed section lists each finding that changed in the bundled worlds, and the time of the script pass on the largest one.
- [ ] Docs: the Test Bench page says that a script use counts, and when Fix is off. One changelog fragment.

For you: read a Placeholder only from a script, then open World Doctor. It is not listed as unused.
