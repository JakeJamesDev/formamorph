# 01: Read Every Script in a Rename

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: low
Model rationale: No named risk and no open decision. Stat, Layer and Opening renames already read the full script list, so this copies them. The tests see the whole result.
Spec: `docs-internal/specs/script-names/spec.md` (Renames, first bullet; Q1; stories 1 and 2)

## What to build

Renaming a trait, a placeholder, an Effect, a Skill or a World Option also updates the scripts on a character's own stats and traits, and the scripts of stat and trait links.

- Trait, placeholder, Effect, Skill, World Option, entity and dictionary renames read the one full script list that stat renames read. Their own short list goes away.
- The dialog names a character's script as it does for a stat rename, and accepting it writes the change to that script.

Not here: new forms of a reference, such as `owner.traits.Brave` (06), and the check list for shared names (06).

This gap is in v3.12.0, so the changelog entry is a Fixed line. Skills are unreleased and need no line of their own.

## Acceptance criteria

- [ ] For each kind above, a rename updates a script on an entity's own stat, on an entity's own trait, on a stat link and on a trait link.
- [ ] The dialog's row for such a script names the entity, and accepting the offer changes that script and no other.
- [ ] A rename still updates World, World Tool, item, Effect, Skill, stat and trait scripts, each one once.
- [ ] Only one script list is left in the rename code.
