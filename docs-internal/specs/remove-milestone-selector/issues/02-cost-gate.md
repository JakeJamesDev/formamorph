# 02: Cost Gate

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: extends the existing turn cost model (memory-turn-model, memory-cost-model) with no prompt, save or world change; token counting only.

## What to build

The gate that decides, with no generation, whether removing the selector saves money (spec: Cost gate; Q7, Q10, Q23, Q24).

- Build every request a turn sends with the app's own builders, in both arms, at each band from 01 and at all three tier windows: narration, planner, Formaquestion, selector, summary.
- Today's arm drops summaries at 01's estimated keep rate, across its sensitivity range. Run with Limit Memories off and on, and with Semantic Memory's Memory Cap off and on. Weigh the cap runs by 01's share of long-save players whose narration stops growing (01: Narration anomaly).
- Simulate prefix caching per arm over consecutive turns: a band that changes misses the cache from the change onward. Report the no-cache and the prefix-cached bound per band and tier.
- Price with production's prices and each request type's own cached share from the private note.
- Formaquestion enters at a fixed assumed rate of questions per turn; report the break-even rate.
- Net cost per turn = the selector's cost minus the added cost of every request that carries more memories.
- The plan states what differs from Keep Every Memory ticket 03's cost result.

## Acceptance criteria

- [x] Net cost per turn by band and tier, both bounds, across the keep-rate range and Limit Memories off/on (`memory-cost-gate.cli.ts`: calibration, per band and tier at 0.6, totals at 0.5 to 0.8; plus a third reading at production's cached shares)
- [x] Spend-weighted total across tiers for the long-save bands (Q23), with each tier reported (Verdict)
- [x] Short-save band against Q10's 2% (Verdict)
- [x] Formaquestion break-even rate (Verdict)
- [x] A `## Verdict`: pass or fail against Q23 and Q10, the numbers as percentages, and what they do not show. On a fail, the landing message to the spec session says so in its first words; by Q22 the effort stops.
- [x] Prices and production figures stay in the private note (the tracked files hold band names and percentages; the numbers are in the memory note `milestone-selector-cost-gate`)

## Verdict

**Pass with caveat.** Modeled, not production. Median bundled world, hosted fit at each tier's window, thinking Off, no questions, price list 1 (the list that fitted the Keep Every Memory paid smoke's bills, not read from production; list 2 is the hosted-tier note's earlier price and is shown below). The mix weights Limit Memories on by 01's share of long-save players whose narration stops growing. Saving is today's cost minus keep-all's, as a percent of today's turn.

**Q23, long saves (B3 to B5), keep rate 0.6, spend-weighted across tiers**

| Bound | Cap off | Cap on | Mix |
|---|---|---|---|
| No cache | +12.7% | +38.2% | +17.8% |
| Prefix cached | -0.7% | +29.6% | +4.8% |
| Production's cached shares | +6.9% | +31.9% | +11.8% |

- **By tier (mix, no cache / prefix cached).** Spark +14.0% / +5.6%, Flame +17.4% / +3.9%, Beacon +17.9% / +5.0%. No tier rises. Every band of every tier is positive in the mix at 0.6, under both bounds.
- **Caveat: the keep rate.** Across 0.5 to 0.8 the total stays positive except at **0.5 on the prefix bound: -2.3%** (no cache +11.5%, shares +5.2%). At 0.7 and 0.8 it reads +14.6% and +16.3% prefix cached. Ticket 06's billed run must check the prefix bound at a low keep rate.
- **Caveat: the cap.** With Limit Memories off, the prefix bound is -0.7% at 0.6 and -9.2% at 0.5; the saving on the prefix bound rests on the cap-on players. Four single bands also read negative with the cap off at 0.6 on the prefix bound (Flame B4 and B5, Beacon B3 and B5); each is positive in the mix.
- **Middle and long bands (mix, prefix cached, 0.5 / 0.6 / 0.8).** B1 +3.8% / +4.4% / +6.7%, B2 +1.6% / +4.5% / +9.9%, B3 +3.6% / +3.2% / +13.9%, B4 -10.0% / +7.3% / +18.6%, B5 -7.4% / +4.8% / +20.9%. With no cache every band is positive at every keep rate. The negative points are B4 and B5 at 0.5.
- **Why.** The selector is 6% of today's turn at B0 and 37% to 39% at B5 (no cache). At a keep rate of 0.6, keep-all puts about two thirds more memories into narration. Narration caches worse than the selector, so the prefix bound loses most of the saving where the band is full.

**Q10, short saves (B0), keep rate 0.6.** Removal saves +5.9% (no cache) and +4.7% (prefix cached); +4.4% at production's shares. Over 0.5 to 0.8 the range is +4.2% to +6.3%. The allowed rise of 2% is not near.

**Formaquestion at 0.2 questions per turn.** A question adds about nothing in long saves, because its story block has a fixed size in both arms, so no break-even rate below 1000 exists there (the saving reads the same with and without questions). Short saves break even at 14.5 questions per turn (prefix cached) to 27.2 (no cache). Long saves read "none below 1000" because the difference is under that bound.

**Differences from Keep Every Memory ticket 03.** That ticket billed one 50-turn story at the default window, with 18% of digests dropped (70% with real verdicts), and found +13.4% at turn 50 with a cache-noise range. This gate counts tokens only, at production's save lengths up to the longest band, with three tier windows, production's keep rate of about 60% (range 50% to 80%), the hosted fit, price list 1 and cached shares by request type. It weighs bands by production spend and the cap by 01's player share.

What this does not show:

- **Verdicts that never change favor today's cache.** Today's arm drops on arrival, so its prompts stay stable. Real verdicts that forget older digests would break its cache, so the gate is conservative for removal.
- Production's real keep rate per save (01's estimate assumes one save per player), the real cached share per turn (the prefix bound is a simulation, the third reading uses mean shares) and real replies. The selector's reply is modeled at a few tokens and counts for under 1% of its cost.
- Production's world mix: the model uses the median bundled world, and its narration prompt is within about 30% of production's per band.
- Planner reads memories only with Thinking Precall. With it on, long saves read +3.8% (no cache) and -3.2% (prefix cached); staged planning reads none.
- Keep-all uses the app's current trimming, not Q13's order. Token counts match when the band is full; which memories leave is not modeled.
- Limit Memories at its default of 12 stands in for the cap, with no relevance ranking. The count is the same, so the no-cache cost is the same. With the prefix cached it is not shown: the real cap picks by relevance and its slots may change every turn, which breaks the cache in both arms. The prefix-bound pass rests on the cap-on players (+29.6% against -0.7% with the cap off).
- Reasoning tokens of the selector are not counted. The spec says its output and reasoning count; the reply is modeled short and Formamorph AI runs it with reasoning off, so the gate is conservative for removal.
- Q24's players who reached the limit are not weighed here. 01 reports their band shares: long saves hold a larger share of their spend than of all players' spend.
- Formaquestion is the story-block text priced as uncached input, not a built request.
- Prices: with the earlier list price the long total reads +17.8% / +0.9% at 0.6 and -6.5% prefix cached at 0.5. Quality is not measured here.

## Landed

**Not verified**

- The keep rate and the cap setting behind the flat-narration players. The cap share is 01's estimate, and the usage rows record no settings.

**For you**

- None.
