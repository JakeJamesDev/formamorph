# 09: Ship Presence Layout H

Status: ready-for-human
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

- [x] `<ENTITIES|roster.presence.markdown>` renders the probe's H block for the probe scenes; a unit test compares the two. Shipped as `roster.presence.norange.nodescription.markdown` (Q51); `presenceCases.test.ts` asserts byte equality for all six probe cases.
- [x] Detail by presence and the axes-only-lower rule are covered by unit tests through the chip seam, each guard proved to bite. `chipValues.test.ts` "the roster scope"; reinstated bugs: Nearby full (8 red), stats raise Nearby (1), summary not lowering Here (1), Movement not folded (4).
- [x] The Elsewhere set holds Known Here, relationship pulls and mentioned people, and nobody else; unit-tested. Reinstated bugs: whole cast (9 red), no mention (6), no pulls (5).
- [x] `selected` with no selection equals `roster`; with a selection it shows the `presence` field and no not-here line. Reinstated bug: selected not roster (1 red).
- [x] Every old scope's output is unchanged (existing chip tests stay green, no snapshot edits). The token corpus gained one line for the new token; no existing line changed.
- [x] Presence probe, quiet-here and the other cases, 8 runs per arm, control vs the shipped H, on the cloud model and on Cydonia 24B. Bar (Q43): fewer presence errors than control, tokens at most 10% over control. Bar met on both; numbers below.
- [x] Changelog fragment for the narrator's new presence block and the new chip options.

For you: read the probe numbers, and check the new chip options in the chip picker.

## Landed

Probe numbers, blind-labeled, control vs shipped H, 48 records per arm:

| Model | Run | Errors control | Errors H | Tokens over control |
|---|---|---|---|---|
| Cloud default | `presence-layout/2026-12-11T21-17-07-105Z` | 11 | 6 | +1.5% |
| Cydonia 24B | `presence-layout/2026-12-11T21-18-53-574Z` | 24 | 6 | +1.5% |

- Cloud by case: call-strict 4→3, quiet-here 6→3, where-is 1→0, others 0→0.
- Cydonia by case: call-strict 4→3, quiet-here 10→1, where-is 9→1, mention-away 1→1, others 0→0.
- Open Chat keeps the old four entity chips; its parity test accepts them for the roster chip (Q51).
- The authoring tour's In Game pane reads the entity through whichever chip the active preset places, Here or Roster.
- The narration A/B, tool-call and memory-story harnesses render `testing/baseline/harness/preLayoutH.ts`, so their earlier numbers stay comparable.

Not verified:
- The chip picker in the browser. The registry tests assert the Roster scope and Presence option labels.
- The mention read in `GameViewer.renderNarration` has no test; it reads `narrationOf` on the last assistant turn, as the history builder below it does.

Follow-ups for the spec session:
- The In Progress changelog entry for the Selected scope still says it carries a not-here mark. Q49 removed that mark.
- The Test Bench's AI Context panel still lists the four separate entity blocks and has no Roster block.
- Without Known Name Only, one-liners show the true name and no stranger-name field.
- Only the narration render fills `mention`, so a custom choices or stat prompt with `roster` lists nobody by name mention.

For you: read the probe numbers, and check the new chip options in the chip picker.
