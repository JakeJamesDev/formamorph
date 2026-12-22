# 05: Skill Scripts

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: world shape: new script names need a world format signal, and the runs join the turn's landing and its re-roll.
Spec: `docs-internal/specs/skills/spec.md` (Turn Pipeline (When Used), Script surface; Q19, R3)

## What to build

An author writes a When Used script on a Skill, tests it, and reads who used it, on whom and whether it hit. Any script can read a character's Skills and cooldowns. Renaming a Skill updates the scripts that name it.

## Acceptance criteria

- [ ] A story use's script runs with the item events at the end of the landing, on a hit and on a miss, and again on a stat re-roll.
- [ ] The script reads `self` (the Skill), `owner` (the user), `args.by`, `args.targets` (entity entries) and `args.hit`. `args.by` is `'story'` here; 08 adds `'player'`.
- [ ] Script writes land through the usual write queue and show their usual source.
- [ ] The world has a `skills` table by name with id, name and description. Each holder's `skills` gives name, usable and hours left, null when ready. Both are read-only.
- [ ] Test Code and the Test Bench run a Skill's script with a chosen user, targets, and hit or miss. The Test Bench line that says scripts do not run is gone (R31).
- [ ] Renaming a Skill updates scripts that name it.
- [ ] The surface list, completions, quick reference and drift guard cover the new names, and the world format detects them.
- [ ] A changelog fragment is written. The final report gives the export-shape reminder for the world format.
