# 02: Effect Power and Strength

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/modifiers/spec.md` (Applying named Effects, Scripts)

Model rationale: settle rules with several interacting modes (strength, per-source chains, Instant) and a script surface change.

## What to build

Each application of a named Effect sets its own duration and power. An author sets power and duration on an item's apply-Effect row, and a script passes them to `apply` with an optional source. Power multiplies every stat amount; trait rows ignore it. Effects gain an Instant duration that applies once and keeps no copy. Under Refresh and Extend, a weaker application is refused and an equal or stronger one replaces the power and time. An Effect switch keeps one copy chain per source, where the source is the applying holder or the world.

## Acceptance criteria

- [x] Apply rows hold power (absent = 1) beside their duration override; the item editor's After Use Effects row edits both. `EffectManager.test.tsx` "sets a row's power, refuses 0 and below…"; `settle.effects.test.ts` "applies at the row's power, from the item's user".
- [x] Script `apply` takes power and source; a call with neither acts as today. `statCodeExecutor.effects.test.ts` "records apply with options…" and the existing call-order case unchanged.
- [x] Power scales stat amounts and leaves trait rows alone. Tested in the Modifier settle. `modifierSettle.power.test.ts` "power" block; mutation-tested.
- [x] Instant applies the Effect's rows once, leaves no ledger entry, and reverses nothing. `modifierSettle.power.test.ts` "Instant" block; trait grant for good in `settle.effects.test.ts`.
- [x] Refresh and Extend refuse a weaker application (no change, no refresh log line) and take an equal or stronger one's power and time. Stack is unchanged. "the strength rule" block; mutation-tested.
- [x] The per-source switch keeps separate chains per source; the stack mode and strength rule apply within a chain. A script apply with no source counts as the world. "the per-source switch" block; mutation-tested.
- [x] The Effects editor shows Instant and the per-source switch. `EffectManager.test.tsx` "offers an Instant duration", "keeps an Effect Separate by Source…", "labels an Instant Effect".
- [x] Script docs and the Effects user doc describe power, source, Instant and the strength rule. `docs/Scripts-Reference.md` Effects, `docs/World-Editor-Effects.md` Profile and Power, `docs/World-Editor-Items.md`.
- [x] Changelog fragment written. `docs-internal/changelog.d/modifiers-02.md`.

## Landed

**Not verified**
- No live check in the app's preview: the editor fields are covered by component tests only.

**For you**
- The new copy: the **Separate by Source** checkbox and hint, the Refresh and Extend hints ("…unless the new power is lower"), and the **Power** field beside an item's After Use Effect row. Look in the World Editor's Effects tab and an item's Effects tab.
- ⚠️ Export shape: worlds gain `{ kind: 'instant' }` durations, `perSource` on an Effect and `power` on an After Use Effect row; saves gain `power` and `from` on a Modifier copy. Both additive, still format 15.
