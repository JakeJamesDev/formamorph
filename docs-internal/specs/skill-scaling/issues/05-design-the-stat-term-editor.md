# 05: Design the Stat Term Editor

Status: ready-for-agent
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

- [ ] The reference shows a stat amount and an Effect power, each with no terms, one term and several terms, plus a broken term.
- [ ] With no terms, the popover holds today's number box and one quiet "Add a stat…" control.
- [ ] With terms, it holds the parts the spec lists. Power has no direction and no rounding switch. The base box takes any number, 0 and negative included.
- [ ] The first term turns −20 into Lower and 20. An amount of 0 starts as Raise. An Effect at full power starts from a base of 1.
- [ ] Removing the last term follows the spec: Lower with a base of −10 becomes 0. A base power above 0 stays. A base power of 0 or less goes back to full power, and the sentence shows it at once.
- [ ] A limit that breaks the rules stays in its box unsaved.
- [ ] The preview has one number box per stat and side, filled with the starting value of the stat as the stat picker lists it. Missing and percent full are worked out from that number. A broken term gets no box.
- [ ] The preview uses the equation module of ticket 02. Its numbers are never saved and make no undo step.
- [ ] An "On the user" stat row with a target term reads as landing for each target. An Apply Effect row reads as using the strongest result. Both show only when the Skill can reach more than one target.
- [ ] The equation wraps inside the sentence on a narrow panel. Frames `.scratch/frames/stat-terms-sentence.png` and `.scratch/frames/stat-terms-popover.png` show both themes at 1280 px and 390 px.
- [ ] Items, traits and Effects show their sentences as before.
- [ ] The design system page and `docs/Design-System.md` describe the pattern.
- [ ] The landed note quotes the user's approval of the look and the labels.

- For you: approve the look and the labels, from the frames or on the design system page.
