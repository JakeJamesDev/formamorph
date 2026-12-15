# 04: Hides Hold on Rerolls and Go

Status: needs-triage
Source: close review 2026-12-14: Regenerate forgets the hide that a naming action ended (D5; "A turn that fails or is canceled restores the hides it started with")
Source: close review 2026-12-14: Regenerate Stats, or a choices reroll that reruns scripts, reads a named entity as still hidden (D9)
Source: close review 2026-12-14: Go brings a hidden entity along as a follower (Solution: "the rest of the game treats the entity as Away")
Blocked by: None (01–03 landed)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: default. Three narrow fixes in known paths, each with a full-view test seam that 03 already built.

## What to build

Three paths still treat a hide wrong after the effort landed. A player can hit each one.

- **Regenerate restores the wrong hides.** A naming action shows the entity, then re-sends on the next render. The send state is captured on that second pass, so it already holds the entity as shown. Regenerate with a non-empty Action List, and Chat's restore, bring back that state. In Chat, the hides from before the turn are then never saved, so a cancel leaves the entity shown. Capture the hides from before the naming action, so a reroll, a failure and a cancel restore them (D5).
- **A stats reroll sees the old hide.** The script view for a reroll starts from the state before the turn, where the hide is still on. The naming check runs only on a fresh send. A reroll of the stats, or of choices that reruns scripts, must read an entity the action named as here, the same as the first run did (D9).
- **Go takes a hidden follower.** Go moves the offered followers with the player and does not check hides. Hiding an entity does not remove it from the offer. A hidden entity must stay behind on Go, the same as an Away entity.
- Keep `docs/Entities.md` true. Changelog fragment with the topic 01 used, only if a player-visible line changes.

Spec: Q2, D5, D9; "Solution", "Ending a hide".

## Acceptance criteria

- [ ] With a non-empty Action List, Regenerate after a naming action restores the hides from before that action, then shows the named entity again (`GameViewer.hides.test.tsx`)
- [ ] In Chat, a cancel after a naming action restores the hide (`GameViewer.hides.test.tsx`)
- [ ] Regenerate Stats after a naming action runs scripts with the named entity as here (`GameViewer.hides.test.tsx`)
- [ ] Go leaves a hidden entity behind even when it was offered as a follower before the hide
- [ ] Each new test fails when its fix is reverted
