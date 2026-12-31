# 01: Read Every Script in a Rename

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: low
Model rationale: No named risk and no open decision. Stat, Layer and Opening renames already read the full script list, so this copies them. The tests see the whole result.
Spec: `docs-internal/specs/script-names/spec.md` (Renames, first bullet; Q1; stories 1 and 2)

## What to build

Renaming a trait, a placeholder, an Effect, a Skill or a World Option also updates the scripts on a character's own stats and traits, and the scripts of stat and trait links.

- Trait, placeholder, Effect, Skill, World Option, entity and dictionary renames read the one full script list that stat renames read. Their own short list goes away.
- The dialog counts a character's script as it does for a certain edit of a stat rename, and accepting it writes the change to that script.

Not here: new forms of a reference, such as `owner.traits.Brave` (06), and the check list for shared names (06).

This gap is in v3.12.0, so the changelog entry is a Fixed line. Skills are unreleased and need no line of their own.

## Acceptance criteria

- [x] For each kind above, a rename updates a script on an entity's own stat, on an entity's own trait, on a stat link and on a trait link. (`statCodeRename.homes.test.ts`, one row per kind)
- [x] The dialog's question counts such a script as a stat rename counts it, and accepting the offer changes that script on that entity and no other. (`CodeRenameOffer.test.tsx`, the entity's own script case)
- [x] A rename still updates World, World Tool, item, Effect, Skill, stat and trait scripts, each one once. (`statCodeRename.homes.test.ts` and the two World Tool case in `CodeRenameOffer.test.tsx`)
- [x] Only one script list is left in the rename code. (read of `statCodeRename.ts`: every branch uses `renameBoxes`)

## Landed

**Not verified**
- Nothing. The app was not opened: the dialog has no new UI.

**For you**
- Rename a trait that two World Tool scripts read, and accept. Both Tools show the new name (World Editor, Tools tab).

**Also fixed**
- Accepting a rename saved only the last World Tool it changed. v3.12.0 has this. The spec session put it in this ticket.

**Mutation check**
- Not run: the server queue held another ticket's check for over 300 s.
