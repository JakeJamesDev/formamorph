# 02: Stat Enabled Gate

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: a new world field read by the live-stat pass, which the panel, the AI context, regen and stat code all follow.

## What to build

A stat gets an Enabled field of Requirement rows on its own panel, the same gate entities and locations have. A Condition with no owner reads the stat's holder. The stat is on while any row holds, and always on with no rows. A warning shows when the rows read only the stat itself, since it could never turn back on, as the entity gate warns.

In this ticket the old stat default and the trait and Option toggles still work: a stat is live only when the old result says on and its Enabled gate holds. Ticket 03 migrates the old fields and removes them.

## Acceptance criteria

- [x] The stat panel shows an Enabled field of Requirement rows, with a hint that says what no rows means. `StatManager.enabledGate.test.tsx`; DOM read and frame in the preview.
- [x] Live stats are computed per holder: a stat whose gate does not hold is hidden from the panel and the AI, with regen and stat code paused, as an off stat is today. The failed gates ride last in every stat source list (`statTraitsInForce`, `entityStatTraitsInForce`, the paged view, pins). `inPlayGates.statGates.test.ts` covers the live pass, and `GamePanels.statGate.test.tsx` covers the panel, world and entity.
- [x] A Condition with no owner reads the stat's holder; a trait Condition flips the stat as the holder gains and loses the trait. `inPlayGates.statGates.test.ts` covers the player and the entity, and the panel test covers the entity trait.
- [x] The self-read warning shows when every row reads only that stat. `statSelfLocked` cases cover the player, entity and Blueprint holders, and the panel shows and hides the warning.
- [x] World format 15's signal covers the new field; entity cards carry it. Covered by the `stat Enabled gate` world and entity fixtures and the card round trip in `galleryImageCard.test.ts`.
- [x] Tests at the live-stat computation and the stat panel field, with a guard proved to bite. Each guard went red with its bug reinstated: the gate source, the panel world, the warning and the card mapping.
- [x] World-Editor-Stats and WorldFormat document the field; CONTEXT.md names the stat Enabled gate.
- [x] Changelog fragment written.

For you: a stat gated on a trait, toggled in play, in the panel and the AI context.

## Landed

**Not verified**
- The AI context and regen were not run live. They read the same gated source lists as the panel, which the tests cover.
- A linked stat's panel (an entity's Link to a Blueprint stat) shows no Enabled field. The rows belong to the Blueprint's own panel, and a Link has none to override. Ruling 4 says "every stat panel", so this one case needs the spec session's word.
- A paged-back turn reads the latest commit's stat gate verdicts, as the entity gates do, not the verdicts of the turn on screen.
- The opening's first stat-code run reads every stat gate as holding. The gates take effect from the first commit, per ruling 1.

**For you**
- A stat gated on a trait, toggled in play, in the panel and the AI context.
- The Enabled field under Availability in the stat panel: `.scratch/modifier-sentences-02/frames/stat-enabled-field.jpg`
