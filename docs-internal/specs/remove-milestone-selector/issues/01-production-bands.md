# 01: Production Bands

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: read-only analysis with no named risk (no prompt, save or world shape); the spec fixes the method.

## What to build

The map from save length to Formamorph AI spend that every later ticket reads (spec: Production bands).

- Read the usage rows over SSH with the server's own code, read-only, aggregates only. Never print account ids, subjects or emails. Keep each query short; a long scan on the live server goes through an in-memory pass, not a long SQL join.
- Band turns by tier and by the selector's prompt size per turn. Report each band's share of spend, overall and for players who reached the weekly limit, and the count of players behind each band.
- Estimate production's keep rate from selector prompt growth per consecutive call against mean summary length. Report its sensitivity range and how the proxy moves with it.
- Report per tier how often narration fills its window.
- Explain why narration prompts in the longest band are about the size of the selector prompt. Read the client code paths that can shrink the narration band (Limit Memories, Semantic Memory, others) and name the cause, or say what would settle it.

Every number stays in the private note (the hosted-tier memory or `.scratch/`), never in a tracked file. The tracked result is band names, percentages and the method.

## Acceptance criteria

- [x] Bands by tier and selector-prompt size, with spend share and player count per band, in the private note (six bands plus "no selector"; every band reported)
- [x] Long-save and short-save bands named per Q24, with the method in the notes (long = the three longest bands; short = the shortest band)
- [x] Keep-rate estimate with its sensitivity range and method (prompt growth per call; two estimators, summary-length overhead varied)
- [x] Narration window-fill rate per tier (read against the nominal window and against the fit's own ceiling)
- [x] The narration-size anomaly has a named cause or a stated way to settle it (cause named, setting unverified; settle method below)
- [x] No production number, id or price in any tracked file (this file holds band names and percentages only; checked by reading it back)

## Landed

**Method.** Read-only SSH with the server's own database module; one in-memory pass over the usage rows; aggregates only. A turn is the rows that share a player and a turn id. Its save-length proxy is the selector request's prompt size. Bands run from the shortest (B0) to the longest (B5), plus "no selector" for turns that sent none. A player "reached the limit" at 100% or more of the tier's weekly allowance in any week (spec session ruling). Numbers, band edges and player counts are in the private memory note `milestone-selector-production-bands`.

**Bands.** Share of all spend: B0 26%, B1 29%, B2 17%, B3 13%, B4 8%, B5 3%, no selector 5%. Long saves are B3 to B5: 23% of all spend and 30% of the spend of players who reached the limit. Short saves are B0. Flame and Beacon turns reach B5; Spark turns stop at B3. The selector's share of a turn's spend rises from about 4% in B0 to about 35-45% in B5.

**Players at the limit.** Many more than three: the spec's "three" counts players who got an allowance-used-up refusal, a narrower signal. By the allowance rule, about one player in eight reached the limit in some week.

**Keep rate.** About 60% of summaries stay in the kept list (range 50% to 80%, by two estimators and by the summary-length overhead). Every band's age in turns scales as 1 divided by the keep rate: halving the rate doubles each band's age.

**Window fill.** No narration call reaches 90% of its tier's window. The fit stops narration at about two thirds to four fifths of the window, because the client fits at the server's characters-per-token estimate and real text has more characters per token. Near that ceiling: Spark most often (about 5% to 12% of calls), Flame 1% to 4%, Beacon 0% to 3%.

**Narration anomaly.** In the longest band narration is about the size of the selector prompt, though narration also carries the world prompt and recent turns, so narration carries fewer memories than the selector's kept list. By player, about three in five long-save players show narration that grows with the kept list. About a quarter show narration that stops growing, and they do not sit at the window ceiling, so the window is not the cause. The released path that does this is an opt-in count cap (Semantic Memory with Memory Cap). Limit Memories and Memory Priority are unreleased. The rows carry no settings, so the cause is UNVERIFIED. It settles in the cost gate: build narration with the cap off and on at each band, then weigh the two by the share of players near the flat pattern. To read the real share, a request header would have to report the cap setting.

### Not verified
- The cause of the flat-narration players: no setting is recorded in the usage rows.
- The keep rate assumes one save per player at a time; players with several saves mix their prompt sizes. There is no save id.

### For you
- Nothing to judge in play. The private note holds the numbers.
