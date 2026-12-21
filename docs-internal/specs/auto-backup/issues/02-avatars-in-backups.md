# 02: Avatars in Backups

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: adds a category to the backup's export shape and restores records by id into the Model Library.

**What to build:** backups carry the player's own library Avatars, and a restore brings them back with their original ids, so every entity, world and save that picks one shows it again (spec, Backup bundle; Q9).

- [ ] The bundle has an **avatars** category with each Avatar's file base64-encoded in chunks into the per-record stream.
- [ ] Bundled Avatars and Supporter copies are left out.
- [ ] Restore upserts each Avatar with its original id through the library store, never through the Model Library's import path.
- [ ] Backup & Restore lists Avatars as a category to pick, like the others.
- [ ] Round-trip test: a library entity whose Avatar pick names a library Avatar resolves to that Avatar after a wipe and restore.
- [ ] Downloaded AI models stay out of every backup.
- [ ] The glossary or player docs that list what a backup holds name Avatars.
