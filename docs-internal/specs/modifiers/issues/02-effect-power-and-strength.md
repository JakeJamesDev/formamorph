# 02: Effect Power and Strength

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Applying named Effects, Scripts)

Model rationale: settle rules with several interacting modes (strength, per-source chains, Instant) and a script surface change.

## What to build

Each application of a named Effect sets its own duration and power. An author sets power and duration on an item's apply-Effect row, and a script passes them to `apply` with an optional source. Power multiplies every stat amount; trait rows ignore it. Effects gain an Instant duration that applies once and keeps no copy. Under Refresh and Extend, a weaker application is refused and an equal or stronger one replaces the power and time. An Effect switch keeps one copy chain per source, where the source is the applying holder or the world.

## Acceptance criteria

- [ ] Apply rows hold power (absent = 1) beside their duration override; the item editor's After Use Effects row edits both.
- [ ] Script `apply` takes power and source; a call with neither acts as today.
- [ ] Power scales stat amounts and leaves trait rows alone. Tested in the Modifier settle.
- [ ] Instant applies the Effect's rows once, leaves no ledger entry, and reverses nothing.
- [ ] Refresh and Extend refuse a weaker application (no change, no refresh log line) and take an equal or stronger one's power and time. Stack is unchanged.
- [ ] The per-source switch keeps separate chains per source; the stack mode and strength rule apply within a chain. A script apply with no source counts as the world.
- [ ] The Effects editor shows Instant and the per-source switch.
- [ ] Script docs and the Effects user doc describe power, source, Instant and the strength rule.
- [ ] Changelog fragment written.
