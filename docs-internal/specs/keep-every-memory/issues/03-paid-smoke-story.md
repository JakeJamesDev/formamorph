# 03: Paid Smoke Story

Status: ready-for-human
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Runs a built harness; judgment is in reading the result.

## What to build

This runs whatever ticket 01's verdict says: the effort stops early only when neither shows a saving (Q24).

One stored story on Formamorph AI through the capped ledger, to check the cost model against billed cost (Q24).

- Refresh the local copy of the hosted settings, and check that the server's reasoning setting matches what production sends for the selector.
- Send, in production order with realistic gaps: the real selector and summary requests of one 50-turn story, and each arm's full narration and planner requests at checkpoints with a 1-token reply.
- Compare billed cost with the model's two bounds. Report cached share by request type.
- Project the full run. If it does not fit the cap, list which stories and checkpoints to keep (Q25).
- Spend limit for this ticket: $0.30 of the shared $2. Ask the user before the first paid call.

Mark: net billed cost per turn falls. The ticket ends with a `## Verdict` section: pass or fail against its mark, the numbers, and what they do not show. On a fail, the landing message to the spec session says so in its first words. If this and ticket 01 both fail, say that the effort stops here.

From ticket 02's landing:

- Start the saved total once with `--new-ledger`, after the user approves the spend. Hold $0.30 with `--cap 0.30`, which reads the saved total.
- Stream the 1-token bodies: the provider sends a cost only on streamed replies (found in this ticket). Stop if one is sent twice.
- Check `costClass` before comparing costs: an `ok` row can carry its worst case.

Ticket 01's result turns on the cached share and on the cached price. Report both, and say which of its bounds the bill is nearer.

## Acceptance criteria

- [x] The user approved the spend before the first paid call (asked for both passes, again for the restart, and again for pass 3)
- [x] The ledger shows the total spent, under $0.30 (it counts 23% of that limit, unbilled rows doubled)
- [x] Billed cost per request type and arm is compared with ticket 01's bounds (tables in the notes; summary below)
- [x] The full run's projection and sample are written down (below)
- [x] The ticket has its `## Verdict`

## Verdict

**Mark: pass.** On one story, billed cost per turn fell on all 8 measured turns of the marked pass (2.9% to 20.8%).
**Q23's 5% at turn 50: both readings, so not shown.** The ruled measure, the mean at 47-50, reads +13.4%, above 5%. On two of
its four turns only today's arm missed the cache. The two turns where both arms hit read +4.6% and +4.0%, below 5%.

Pass 3 is the marked one. It plays 50 turns of one stored story (stored lengths, Veilwood, default window), turn by turn,
and today's arm carries the real verdicts. Narration output is modeled; everything else is billed.

| Turns | Saving, billed | Saving per turn | Same turns priced at no cache / prefix cached |
|---|---|---|---|
| 9-10 | +5.2% | +5.6, +4.8 | +6.9% / +6.1% |
| 24-25 | +3.4% | +3.9, +2.9 | +6.4% / +5.1% |
| 47-50 | +13.4% | +20.8, +19.3, +4.6, +4.0 | +4.4% / +1.2% |

- **Real verdicts change the size.** The selector on Formamorph AI dropped 70% on arrival (35 of 50) and forgot 2, none
  malformed. Other models: 19% (73 of 376 aged) for the free endpoint's s1 chains in `facts.json`, 6% in the audit. Today's prompt is then
  smaller, so removal saves less. At 70% the model says +3.3% with no cache and -0.2% with the prefix cached at 47-50.
- **What it drops.** No dropped or forgotten digest is the source of a question: all ten stayed kept to the end. The 35
  arrival drops read as filler, in one script that is mostly filler (14 of 51 digests ended kept). The two forgets are
  the borrowed silver and the borrowed lantern, after each was returned. So on this model today's selector settles the
  thread that the spec names as keep-all's weakness.
- **The ruled 18% passes, reported beside it, not marked.** At stored lengths 47-50: +9.5% (+8.0 to +10.3 per turn). At 24-25,
  +20.2% is cache luck. At 290-character summaries 47-50: +22.2%, and 24-25: -8.7%, both also cache luck.
- **Cache noise** is the largest term. A narration's cached share was 40% (today) and 56% (keep) in pass 1, and 22% and
  40% in pass 3. Per turn it is none, or 64% to 90%.
- **The bill against the bounds.** At stored lengths the selector was 85-94% of the way from no cache to prefix cached (57% at
  290 characters), the planner's input 88%, other passes 55-85%, the narration 29-79%. So the bill is nearer the prefix bound,
  except for the narration in pass 3. The bill fits one fixed price list on all 177 rows of pass 1; the
  report uses it. It is not the copied list. Cached input is dearer than the tenth that ticket 01 also tried.
- **Precall planner.** It adds 3.1% of the turn at 47-50 with real verdicts (1.0% at 18%). At 49-50
  that leaves about 0.5%; at 24-25, about 2.6%. The planner's reply is not priced, and its cost is not in the turn.

**Spend.** The ledger counts 23% of $0.30 over every request, the first attempt included. Passes 1 to 3 sent 177 + 33 + 94,
all finished and billed, with no retries. Priming turns were 23%, 27% and 25% of each pass. The first attempt (38 finished
requests, 12 not billed, 2.8% of the limit at cost, and one call stopped in flight) is left out of every result. A non-streamed
reply carries no billed cost, so every list streams.

**Settings.** The copy was refreshed before the first call and is unchanged. Reasoning is off for every type, and no reply of
the selector held thinking.

**Full run projection, as a share of the $2 cap**

| Part | Share |
|---|---|
| One story, 50 real selector requests | 0.2% |
| One story, 10 questions in both arms | about 0.35% |
| One 50-turn cost check, every type, as pass 1 | 1.2% |
| One 100-turn cost check (estimate, not measured) | about 3% |

- Counted so far, every run: 3.5%. 24 stories with facts and 50-turn checks: about 45%. 100-turn checks on all 24 would
  pass the cap.
- Sample (about 85% of the cap in all): all 24 stories for facts and for the 50-turn check; 100-turn checks on 12. Cut the 100-turn checks first, then
  the 50-turn checks, then facts.
- The 5% rule needs a cache-matched measure: many more turns per cell, or a cost computed on an equal cached share. One
  story cannot carry it.

What this does not show:

- One story, one script, one hour, one model and provider. Turns 100 were not sent.
- Pass 3 takes the cost of the passes without memories from pass 1, so the percent mixes two runs.
- The tag removes cache hits on prefixes other players share, so the billed cached share is a lower bound for production.
- The selector, summary and other passes are not tagged, so early turns may reuse an earlier pass's cache.
- Whether the free endpoint's facts result holds with a selector that drops this much.

## Landed

**Not verified**

- Q23 at 50 and the saving at 100 turns: see the Verdict. Ticket 08 must answer them.

**For you**

- None.
