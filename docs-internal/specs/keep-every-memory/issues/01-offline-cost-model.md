# 01: Offline Cost Model

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Careful accounting across every request type; little code.

## What to build

A script that prices one turn with and without the selector, with no model calls (Q23, Q24; spec: Cost model).

- From the stored story chains, build every request a turn sends under each arm, with the app's own builders and full prompts for an average authored world: narration, planner, choices, stat updates and the other passes as they are, selector, summary, and Formaquestion where it reads the story.
- Report input and output tokens per turn at 50, 100 and 200 turns, for summaries of about 90 and about 290 characters.
- Price each request with no caching and with the shared prefix cached, using the provider's public list prices. Report both bounds. Keep any figure that describes the production service out of the repo.
- The stored chains are in the main checkout's untracked `.scratch/keep-every-memory/` (`facts.json`, `dlg.json`, `replay.json`). Ask if they are missing.

Mark: a saving of at least 5% of turn cost at 50 turns, and no rise at 100, under at least one caching bound. The ticket ends with a `## Verdict` section: pass or fail against its mark, the numbers, and what they do not show. On a fail, the landing message to the spec session says so in its first words.

## Acceptance criteria

- [x] The script prints tokens and cost per request type, per arm, per length and per caching bound (the run's tables, in cost-model-tables.md)
- [x] Arms differ only in requests that carry memories, shown by a byte comparison of every other request (149,952 requests with no memories equal in both arms, and memory requests equal with the memories cut out; a one-off changed action in one arm failed the run)
- [x] A run with a fixed input gives the same output twice (two facts runs gave the same tables)
- [x] The notes hold the table and how to run it (notes.md and cost-model-tables.md)
- [x] The ticket has its `## Verdict` (below)

## Verdict

**Pass.** Modeled, not production. Default window, 18% dropped, Thinking Off, Veilwood (the median bundled world), 24 facts chains. The mark holds under both caching bounds at both narration lengths and both summary lengths.

| Summaries, narrations (characters) | Saving at 50, no cache / prefix cached | Saving at 100 |
|---|---|---|
| 86, 705 | 10.9% / 8.7% | 14.7% / 10.6% |
| 290, 705 | 18.0% / 12.8% | 30.0% / 22.4% |
| 86, 1,600 | 9.0% / 6.4% | 12.4% / 8.3% |
| 290, 1,600 | 15.5% / 10.1% | 27.8% / 19.6% |

- **Flips.** No drop rate and no window from 8K to 64K fails the mark. At 45% the cached bound no longer reaches 5% (1.2-4.4%), so the pass rests on no cache (5.9-8.4%).
- **Cache discount.** With cached input at a tenth of the input price, the 18% cached saving is 1.8-4.0% at 50, and at 45% keep-all costs more. Only the no-cache bound passes there.
- **Whole story.** The running total to turn 50 saves 7.3-13.2% / 5.5-10.1%.
- **Largest world.** Emberwatch (8 stats, 35 items) saves 7.6-15.9% / 5.4-11.7% at 50 and passes.
- **Overflow.** At the default window, 290-character summaries overflow by turn 100 in both arms. With 1,600-character narrations, stored summaries overflow by turn 200 in keep-all and in half of today's stories. Today's trimming decides there.
- **Turn 200.** With 290-character summaries the selector request no longer fits the default window. It is priced as sent, so that saving is not reliable.
- **Precall planner.** It passes, but at 1,600-character narrations only with no cache. The worst cached figure is -3.9% at turn 100. Staged planning reads no memories.
- **Formaquestion.** A question adds at most 292 input tokens. Eight a turn cancel the smallest saving, with no cache. Its request is not built, only the story text in it.

What this does not show:

- The billed share of cached input; the two bounds only bracket it. The cached bound also prices few distinct turns, because the chains share one script.
- Real verdicts. Drops are a fixed hash at a fixed rate, and the new trimming is not built.
- Selector thinking, which the spec states is off.
- Schema text, Tools, changing stats and locations, the AI Clock, diaries, entity moves and longer replies. They cost the same in both arms, so each lowers the percent.
- Real lengths: one person's ten exports, of which two reach 50 turns.

## Landed

**Not verified**

- None.

**For you**

- None.
