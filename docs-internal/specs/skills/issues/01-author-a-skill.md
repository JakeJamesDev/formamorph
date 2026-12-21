# 01: Author a Skill

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: world shape: a new world list, a new row union and a world format bump.
Spec: `docs-internal/specs/skills/spec.md` (World shape, UI, Copy; Q17–Q20, Q24, Q28, R2, R7)

## What to build

An author opens a Skills manager beside Effects, creates a Skill in a folder and fills in every field: name, description, AI description, cost, cooldown, Condition, target kind, Where, success chance and result rows. The entity editor gains a Skill list, the played persona's included. The world saves, loads and exports it all.

Result rows are their own union of three kinds: an Instant stat change (value or max), Apply Effect with power and duration, and Remove Effects by Effect or by tag. Each row acts on the target or on the user.

This ticket owns the Skill type, its normalizer, the row editor and the world format entry. The When Used script field is stored and normalized here; its editor comes in 05. Nothing uses a Skill in play yet.

## Acceptance criteria

- [ ] A Skill with every field set round-trips through save, load and world export.
- [ ] The normalizer keeps the three row kinds and drops a timed plain, trait or Body row stored on a Skill.
- [ ] An absent cost, cooldown, Condition, Where or success chance reads as free, none, always, both and always hits.
- [ ] Deleting a stat, an Effect or a Skill leaves no broken reference: the editor treats it as it treats the same deletion for Effects and item rows today.
- [ ] A world without Skills loads unchanged. A world with Skills carries the new world format, and a world without them does not need it.
- [ ] An entity exported by itself treats its Skill ids as entity export treats Effect ids today; the ticket records what that behavior is.
- [ ] The manager and every new modal have a dev-route entry, reuse existing editor patterns, and render in both themes.
- [ ] The glossary gains Skill. Labels and hints are written from a facts list per the Writing Guide. A changelog fragment is written.
- [ ] The final report gives the export-shape reminder for the world format.

- For you: create a Heal and a Drain Life in the Skills manager and judge whether the row editor reads clearly.
