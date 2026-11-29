# 04: Tags And Script Verbs

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/effects/spec.md` (Script surface, Q12)

Model rationale: widens the stat code surface with writes that must route through the settle; the drift guard and rename code are wide.

## What to build

Effects carry author tags. Scripts can apply an Effect to any holder (with an optional duration override), remove an Effect by name, remove every Effect with a tag, and read a holder's active Effects (name, tags, time left, copies). Every write goes through the Effect settle. This ticket owns the sandbox shape of an Effect, which ticket 05 reuses for `self`.

## Acceptance criteria

- [x] The editor edits an Effect's tags. `EffectsEditor.test.tsx` "adds a tag to an Effect…": adds a tag, keeps it through a reload, drops a repeat in another case.
- [x] Executor tests cover each verb on the player and on an entity, including remove by tag across several Effects. `statCodeExecutor.effects.test.ts` records apply, remove and removeEffects on `persona` and `entities.Keeper`; `effectSettle.writes.test.ts` removes a tag across Poison and Venom on hero and guard, and only on the named holder.
- [x] Writes land through the settle: a script-applied Effect follows its stack mode and expires like an item-applied one. `effectSettle.writes.test.ts` "follows the stack mode…" (Refresh is the only mode until 03); `settle.effects.test.ts` lands a `you` write on the played entity; `GameViewer.effects.test.tsx` "lands a script's apply…" (mutation: dropping the landing call turns it red).
- [x] The surface list, completions and quick reference name the new verbs; the drift guard passes, and fails when a verb is removed from the executor. `statCodeSurface.test.ts` "describes every field of an effects entry…" went red with `remove` removed from the executor; Quick Reference, Variables tree and entity/persona member guards updated.
- [x] Renaming an Effect updates scripts that name it. `statCodeRename.effects.test.ts`; the Effect name field calls `useRenameField({ root: 'effects' })`.
- [x] Test Code runs a script that applies an Effect and shows the result. `statCodeTestRun.effects.test.ts`: lists each call with its holder, applies nothing (R20).
- [x] Changelog fragment written. `docs-internal/changelog.d/effects-04.md`.

## Landed

Spec rulings used: R14 (script API shape), R20 (Test Code lists the calls).

**Not verified**

- Nothing unticked. No browser frames: the Tags field reuses `KeywordChips`, checked in jsdom only.

**For you**

- World Items → Effects: open an Effect, add a tag or two, and check the "Add tag" field reads well beside the other rows.
- A script box: type `effects.` and `persona.` and check the Variables menu lists Effects, `effects` and `removeEffects`.

**Follow-ups**

- A World Tool's saved writes (`SavedScriptWrites`) carry no Effect writes, so a stat re-roll that replays a World Tool drops its Effect calls. Adding them is a save-shape change.
- Holder reads (`persona.effects`) show the turn's start for every script in a chain, not the state the script before left, as item reads do.
