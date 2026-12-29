# 06: Edit Stat Terms in the Results Tab

Status: ready-for-agent
Blocked by: 05
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: the default: ticket 05 settles the look and the labels, and tests settle the behavior.
Spec: `docs-internal/specs/skill-scaling/spec.md` (World Editor; Docs and glossary; Q5, Q13, Q14; Seam 4)

## What to build

An author opens a Skill's Results tab, clicks an amount or a power, and adds a stat to it. The sentence then reads as the full equation. Undo works on each part.

Use the components from ticket 05. Only a Skill's rows get them.

## Acceptance criteria

- [ ] An author can add, edit and remove terms, limits and the rounding switch on a stat row and on an Apply Effect row. The result is saved in the world.
- [ ] It works the same in Simple and Advanced mode.
- [ ] The stat picker is the one result rows use.
- [ ] A deleted stat leaves its term in place. The term shows as broken and counts as 0.
- [ ] Each part has its own undo step. Undo and Reveal Origin land on the changed part when the popover is open, and on the equation in the sentence when it is closed.
- [ ] Preview numbers make no undo step and are never saved.
- [ ] Rows on items, traits and Effects have no terms and look as before.
- [ ] The Skills wiki page gets a section on scaling. It has a worked example with a target's defense as a minus term.
- [ ] That section says that an Effect that scales with the stat its Skill costs may be too weak to renew, and that scaling with that stat's max avoids this.
- [ ] A changelog fragment is written under the Skills topic.

- For you: add a term to a Skill you know, and check that the sentence and the preview say what you expect.
