# 04: Count a Blocked Hit

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: named risk: the ticket changes the save shape, and a wrong result shows only on a stat re-roll of a queued use.
Spec: `docs-internal/specs/skill-scaling/spec.md` (World shape; Skill Use module; Q18, R51; Seam 2)

## What to build

Firebolt hits a knight whose Armor brings it to 0. The story shows a burn, and the stat pass then answers "Health −15". Today that lands, because the Skill moved nothing. Now the game drops it, so Armor works as the author wrote it.

⚠️ Save-shape change. A turn already keeps what its queued Skills moved. It now also keeps the direction of each of their results that came out at 0, because a stat re-roll does not land them again.

Ticket 03 already reports each Effect dropped at power 0 in a use's writes (`dropped`). The landing of uses logs it but does not pass it on yet; this ticket carries it to the R51 rule.

## Acceptance criteria

- [x] On a hit, a scaled stat result of 0 drops a stat-pass change in its direction, on that holder and stat. This holds for the player's stats and for a present character's. **Evidence:** `turnActions.skillUses.test.tsx`: Bram and the played Wren both keep 45 Health.
- [x] An Effect dropped at power 0 does the same for each of its value and max rows. **Evidence:** `skillUse.test.ts` (value and max rows; min, regen and 0 rows left out); the Effect case in `turnActions.skillUses.test.tsx`.
- [x] A change in the other direction lands. So does a change to another stat or another holder. **Evidence:** `skillRepeats.test.ts`; Bram's Focus and Odette's Health land in the turn test.
- [x] A miss drops nothing beyond what R51 drops today. A plain row of 0 drops nothing. **Evidence:** `skillUse.test.ts`: neither one reports a result.
- [x] When other changes this turn moved the same stat, both rules hold together: a net move drops its own direction, and a result of 0 drops the direction it reported. **Evidence:** `skillRepeats.test.ts`.
- [x] The rule gives the same result live and on a stat re-roll, for a story use and for a queued use. **Evidence:** Each turn test reads the stats after the send and again after the re-roll, the queued one after a save and load.
- [x] A save made before this change loads and re-rolls as before. **Evidence:** `turnActions.queuedSkills.test.tsx`: the same save without `blocked` lets the wound land.
- [x] The landed note proves with the release tags whether the queued Skills' saved moves are still unreleased. If they are, no new save format is added. **Evidence:** See the landed note.
- [x] A changelog fragment is written under the Skills topic. **Evidence:** `docs-internal/changelog.d/skill-scaling-04.md`.

- For you: use an attack Skill on a target that blocks it fully, and check that the target loses nothing. The story may still describe a hit.

## Landed

⚠️ **Save-shape change:** a sent list gains the optional `blocked`, the queued Skills' results that came out at 0. A save without it reads as none.

**No new save format.** The queued Skills' saved `moves` came with `df12720e5` (2026-12-23). `git tag --contains df12720e5` lists no tag, and `git merge-base --is-ancestor df12720e5 v3.12.0` says no. v3.12.0 is the newest release, so `moves` is unreleased and `blocked` joins the same format 16.

**Not verified**

- Not played against a live model. The turn tests give the stat pass a fixed reply.
- A queued Effect that drops at power 0, and a queued result on the player, have no turn test of their own. They use the code path that the queued stat row tests.

**For you**

- Use an attack Skill on a target that blocks it fully, and check that the target loses nothing. The story may still describe a hit.

Review: two reviewer agents (Standards, Spec). The Spec review found no defect. Fixed from Standards: one shared join for the Skills' changes, a clearer name for a result's direction, and three turn tests that repeated lower tests are gone.
