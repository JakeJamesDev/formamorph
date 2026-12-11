# 09: Ship Presence Layout H

Status: ready-for-agent
Blocked by: None (08 landed)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Opus at medium: a new chip scope and field with unit tests, one prompt edit, and a probe rerun against the real renderer.

## What to build

The presence probe picked Layout H (Q44, Q45). This ticket ships it in the app through the Entities chip (Q46–Q50).

- **`roster` scope.** One block for everyone in the Elsewhere set and everyone present, in roster order (Q43). Detail follows presence: Here full, Nearby summary, Elsewhere and Away a one-liner with the place. A chip's detail axes only lower it (Q48).
- **`presence` field.** Each entry gets one Presence line: Here, Nearby (place), Elsewhere (true Position), Away. One Here value covers in-scene and quiet people (Q44). The Movement tag folds into the same line (Q43). Any scope may use the field (Q46).
- **Elsewhere set.** Known Here, relationship pulls, and anyone the action or the last narration mentions. Never the whole cast (Q43).
- **`selected` builds on `roster`.** With no selection it renders exactly what `roster` renders. With a selection it renders the picks at their tiers with the `presence` field. Its own here mark and not-here line go (Q49).
- **Default narrator prompt.** Its four entity blocks become one `<ENTITIES|roster.presence.markdown>` chip with the H opening line. The choices, planner and director prompts keep today's blocks (Q47).
- **Old scopes unchanged.** A world's own prompt with the old four chips renders byte-for-byte as today. No migration, no export-shape change (Q50).
- **Chip picker.** `roster` and `presence` appear in the chip picker with their help text, like the other scopes and fields.
- **Probe on the real renderer.** The presence probe's H arm renders through the shipped chip, not the probe-only renderer.

## Acceptance criteria

- [ ] `<ENTITIES|roster.presence.markdown>` renders the probe's H block for the probe scenes; a unit test compares the two.
- [ ] Detail by presence and the axes-only-lower rule are covered by unit tests through the chip seam, each guard proved to bite.
- [ ] The Elsewhere set holds Known Here, relationship pulls and mentioned people, and nobody else; unit-tested.
- [ ] `selected` with no selection equals `roster`; with a selection it shows the `presence` field and no not-here line.
- [ ] Every old scope's output is unchanged (existing chip tests stay green, no snapshot edits).
- [ ] Presence probe, quiet-here and the other cases, 8 runs per arm, control vs the shipped H, on the cloud model and on Cydonia 24B. Bar (Q43): fewer presence errors than control, tokens at most 10% over control.
- [ ] Changelog fragment for the narrator's new presence block and the new chip options.

For you: read the probe numbers, and check the new chip options in the chip picker.
