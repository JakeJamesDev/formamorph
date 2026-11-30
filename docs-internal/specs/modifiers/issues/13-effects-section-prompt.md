# 13: Effects Section Prompt

Status: ready-for-agent
Blocked by: 10
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Narrator)

Model rationale: prompt work judged by cloud probe numbers with in-batch controls.

## What to build

The narrator reflects held named Effects and timed plain rows (a potion still acting) when the scene touches them. Ticket 10's probes showed the `<EFFECTS>` line is present but almost never reflected, for potions and named Effects alike, whatever the line's wording. This ticket reworks the Effects section of the narration prompt (its preamble and where the section sits) so the narrator uses it, without leaking numbers.

Start from ticket 10's probe (`testing/baseline/harness/timed-modifier-probe.cli.ts`) and its Landed numbers. Read `docs-internal/notes/prompt-writing-guide/notes.md` first.

## Acceptance criteria

- [ ] The Effects section prose or placement in `GamePrompts.ts` changes; positive contracts, no example values a small model can parrot.
- [ ] Cloud probe: the potion and a named Effect are each reflected clearly more often than ticket 10's baseline (none 0/48, named Effect 2/48), with in-batch controls and paired seeds.
- [ ] Named Effect lines give time left, as timed plain rows do (story 38; ticket 10 left them as before).
- [ ] Numbers leaked: 0 in every arm.
- [ ] No regression on the baseline narration probes (`probe` skill).
- [ ] Changelog fragment written.

For you: a few turns with a warmth tonic and a named Effect where the scene should show them.
