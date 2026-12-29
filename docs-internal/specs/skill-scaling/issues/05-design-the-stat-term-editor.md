# 05: Design the Stat Term Editor

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: judgment: the look of a new visual pattern and its labels, which the user approves.
Spec: `docs-internal/specs/skill-scaling/spec.md` (World Editor; Q5, Q9, Q13, Q14; Seam 4)

## What to build

The design system's Modifier Sentences reference shows a working Stat Term editor. The amount or power in the sentence shows the full equation. A click opens a popover with the base, the direction, the terms, the limits, the rounding switch and a live preview.

Build it as the real components, on sample rows, with the labels in the language catalogs. The Results tab does not change here; ticket 06 puts these components in it.

**Stop for the user before the landing.** Show the frames, and land only after the user approves the look and the labels.

## Acceptance criteria

- [x] The reference shows a stat amount and an Effect power, each with no terms, one term and several terms, plus a broken term. (both frames, `ModifierSentencesReference`)
- [x] With no terms, the popover holds today's number box and one quiet "Add a stat…" control. (popover frame, *no stats*)
- [x] With terms, it holds the parts the spec lists. Power has no direction and no rounding switch. The base box takes any number, 0 and negative included. (popover frame; `StatTermEditor.test.tsx`: *takes a base of 0 and below, and gives a power no direction or rounding*)
- [x] The first term turns −20 into Lower and 20. An amount of 0 starts as Raise. An Effect at full power starts from a base of 1. The conversion is ticket 02's `directedAmount`. (`statTerms.test.ts`: *gives a plain amount its direction*, *starts full power from 1*)
- [x] Removing the last term follows the spec: Lower with a base of −10 becomes 0. A base power above 0 stays. A base power of 0 or less goes back to full power, and the sentence shows it at once. (`statTerms.test.ts`: *turns the base back into a signed amount*; `StatTermEditor.test.tsx`: *gives back full power*)
- [x] A limit that breaks the rules stays in its box unsaved. (`StatTermEditor.test.tsx`: *the limits*; a lone "-" checked in Chromium)
- [x] The preview has one number box per stat and side, filled with the starting value of the stat as the stat picker lists it. Missing and percent full are worked out from that number. A broken term gets no box. (`StatTermEditor.test.tsx`: *has one box per stat and side*, *works out the result from the number typed*)
- [x] The preview uses the equation module of ticket 02. Its numbers are never saved and make no undo step. (`scaledAmount` and `scaledPower`; the test shows that typing never calls `onChange`, and the box has no world field frame)
- [x] An "On the user" stat row with a target term reads as landing for each target. An Apply Effect row reads as using the strongest result. Both show only when the Skill can reach more than one target. (`StatTermEditor.test.tsx`: *says what lands only for a user row*)
- [x] The equation wraps inside the sentence on a narrow panel. Frames `.scratch/frames/stat-terms-sentence.png` and `.scratch/frames/stat-terms-popover.png` show both themes at 1280 px and 390 px. (both frames)
- [x] Items, traits and Effects show their sentences as before. (`ModifiersField`, `ItemModifiersField` and `SkillManager` tests)
- [x] The design system page and `docs/Design-System.md` describe the pattern. (the *Stat Term editor* section)
- [x] The landed note quotes the user's approval of the look and the labels. (below)

- For you: approve the look and the labels, from the frames or on the design system page.

## Landed

**Approval:** the user saw both frames, the label list and the choices below, and answered "Approve both" to "Do you approve the look and the labels?" (2026-12-29).

- Limits show in the sentence.
- Rounding that is turned off shows only in the popover.
- A base of 0 is left out of the sentence.

Frames: `.scratch/skill-scaling-05/frames/stat-terms-sentence.png`, `.scratch/skill-scaling-05/frames/stat-terms-popover.png`.

**Not verified**: none.

**For you**: approve the look and the labels, from the frames or on the design system page. Done, see above.

**For ticket 06:**

- Pass `scaling={{ manyTargets }}` to `SkillResultsField`. `manyTargets` is true when the Skill can reach more than one target.
- With the popover closed, a reveal of `rows/<id>/scale/...` finds no field yet. The closed sentence carries only `rows/<id>/amount` or `rows/<id>/power`.

The literal guard's callee list gained `fieldFrame`, beside its sibling `fieldPath`.
