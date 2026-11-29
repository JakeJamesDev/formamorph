# 03: Stack Modes

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/effects/spec.md` (Effect settle module, Q6, Q11, Q16)

Model rationale: contained rules inside the settle module ticket 01 builds, plus two editor fields.

## What to build

Each Effect picks a stack mode: Refresh, Extend or Stack. Extend adds the new duration to the time left. Stack adds a separate copy with its own timer and rows, up to an optional max; at the cap the oldest copy ends and the new one starts. Permanent stays Permanent under Refresh and Extend; the Stack cap ends the oldest copy, Permanent or not (R24). The Effects list shows a copy count for stacked Effects.

## Acceptance criteria

- [x] The editor offers Refresh, Extend and Stack, and a max-copies field only for Stack. `EffectsEditor.test.tsx` "offers a stack mode…"; preview frame, and the mode buttons held position across all four picks.
- [x] Settle tests cover each mode, the cap replacing the oldest copy, and Permanent under each mode. `effectSettle.test.ts` "stack modes"; 9 reinstated bugs each turned them red.
- [x] Each Stack copy reverses only its own value deltas on expiry. "reverses only the expiring Stack copy's own values".
- [x] The Effects list shows a copy count for a stacked Effect and its soonest end time. "lists stacked copies as one row…" through `effectViews`; not seen in a running game.
- [x] CONTEXT.md gains **Stack Mode**.
- [x] Changelog fragment written.

## Landed

World export shape: an Effect gains the optional `stackMode` and `maxCopies` (additive). Save shape unchanged.

**Not verified**
- The stacked row in a running game's Inventory tab. Only `effectViews` output was checked.

**For you**
- The **When Applied Again** and **Max Copies** copy: World Editor → Items → Effects (`#dev?modal=worldEditor&tab=items&subtab=worldEffects&fixture=items`, then add an Effect).
- Editor frame, taken before Max Copies kept its space: `.scratch/effects-03/frames/editor-stack.jpg`.
- Max Copies keeps its blank space under Refresh and Extend, so the fields below never move.
