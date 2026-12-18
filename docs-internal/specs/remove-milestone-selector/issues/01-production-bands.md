# 01: Production Bands

Status: ready-for-agent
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

- [ ] Bands by tier and selector-prompt size, with spend share and player count per band, in the private note
- [ ] Long-save and short-save bands named per Q24, with the method in the notes
- [ ] Keep-rate estimate with its sensitivity range and method
- [ ] Narration window-fill rate per tier
- [ ] The narration-size anomaly has a named cause or a stated way to settle it
- [ ] No production number, id or price in any tracked file
