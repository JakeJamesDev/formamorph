# 06: Edit Stat Terms in the Results Tab

Status: ready-for-human
Blocked by: 05
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: the default: ticket 05 settles the look and the labels, and tests settle the behavior.
Spec: `docs-internal/specs/skill-scaling/spec.md` (World Editor; Docs and glossary; Q5, Q13, Q14; Seam 4)

## What to build

An author opens a Skill's Results tab, clicks an amount or a power, and adds a stat to it. The sentence then reads as the full equation. Undo works on each part.

Use the components from ticket 05. Only a Skill's rows get them.

Two notes from ticket 05:

- Pass `scaling={{ manyTargets }}` to `SkillResultsField`. `manyTargets` is true when the Skill can reach more than one target.
- With the popover closed, a reveal of a part of the scale finds no field yet, because the closed sentence carries only the amount or power path. This ticket closes that gap.

## Acceptance criteria

- [x] An author can add, edit and remove terms, limits and the rounding switch on a stat row and on an Apply Effect row. The result is saved in the world. — `SkillManager.test.tsx`, "a Skill's Stat Terms", on both row kinds; live check on the items fixture.
- [x] It works the same in Simple and Advanced mode. — that test runs in both modes.
- [x] The stat picker is the one result rows use. — `StatTermEditor` draws `StatOptions`, the list result rows draw.
- [x] A deleted stat leaves its term in place. The term shows as broken and counts as 0. — `SkillManager.test.tsx` removes the stat; `statTerms` tests cover the 0.
- [x] Each part has its own undo step. Undo and Reveal Origin land on the changed part when the popover is open, and on the equation in the sentence when it is closed. — `WorldEditor.historyFieldPulse.test.tsx` and `historyField.test.ts`; Reveal Origin uses the same reveal path.
- [x] Preview numbers make no undo step and are never saved. — `StatTermEditor` test "works out the result from the number typed, and never saves it".
- [x] Rows on items, traits and Effects have no terms and look as before. — only `SkillManager` passes `scaling`; the existing row tests pass.
- [x] The Skills wiki page gets a section on scaling. It has a worked example with a target's defense as a minus term. — "Scale a Skill with Stats" in `docs/World-Editor-Skills.md`.
- [x] That section says that an Effect that scales with the stat its Skill costs may be too weak to renew, and that scaling with that stat's max avoids this. — the warning under the example.
- [x] A changelog fragment is written under the Skills topic. — `docs-internal/changelog.d/skill-scaling-06.md`.

- For you: add a term to a Skill you know, and check that the sentence and the preview say what you expect.

## Landed

Two review agents read the diff (standards and spec). Their findings are fixed in the commit.

Also changed: one stale line in `docs/World-Editor-Effects.md` about which tool can scale an Effect's power.

**Not verified**

- A live Undo while the popover is closing. A unit test covers the rule with a built DOM.
- Undo and redo pulses on an Apply Effect row's power. The tests use a stat row.
- The live check ran before the review fixes, in Simple mode at 1280×800.

**For you**

- Add a term to a Skill you know, and check that the sentence and the preview say what you expect.
