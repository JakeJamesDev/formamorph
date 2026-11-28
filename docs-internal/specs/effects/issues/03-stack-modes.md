# 03: Stack Modes

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/effects/spec.md` (Effect settle module, Q6, Q11, Q16)

Model rationale: contained rules inside the settle module ticket 01 builds, plus two editor fields.

## What to build

Each Effect picks a stack mode: Refresh, Extend or Stack. Extend adds the new duration to the time left. Stack adds a separate copy with its own timer and rows, up to an optional max; at the cap the oldest copy ends and the new one starts. Permanent stays Permanent under every mode. The Effects list shows a copy count for stacked Effects.

## Acceptance criteria

- [ ] The editor offers Refresh, Extend and Stack, and a max-copies field only for Stack.
- [ ] Settle tests cover each mode, the cap replacing the oldest copy, and Permanent under each mode.
- [ ] Each Stack copy reverses only its own value deltas on expiry.
- [ ] The Effects list shows a copy count for a stacked Effect and its soonest end time.
- [ ] CONTEXT.md gains **Stack Mode**.
- [ ] Changelog fragment written.
