# 01: Roll Draws as One String

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk or open judgment; the draw logic is unchanged and the spec fixes the encoding.

**What to build:** The roll rule's shipped state carries the draws as one JSON string. The sandbox parses it on the first `roll()` of a run, so a Script that never rolls stops paying to clone and parse the draws (spec, "Roll draws").

- [x] The host ships the roll draws as one JSON string; the draw logic and the random source are unchanged. `statCodeExecutor.ts` stringifies the same list; `drawRoll` is untouched.
- [x] The sandbox parses the draws once, on the first `roll()`, and reads the parsed list after. `startStateHook` in `sandboxRules.ts`; `scriptSandbox.test.ts` "parses the shipped draws once".
- [x] Under a pinned random source, `roll()` returns the same draws as before, including entries with no draw. `scriptSandbox.test.ts` "rolls shipped draws by index" (pinned `Math.random`, null entry); `statCodeExecutor.test.ts` "draws roll() from the entry it hangs off" passes.
- [x] A run without `roll()` never parses the draws, shown by a spied parse on the sandbox side. Spy on `JSON.parse`: 0 parses of the draws string without `roll()`, 1 with three rolls. Mutation: an eager parse fails that test; restored and checked.
- [x] The ticket reports the large world's build-plus-clone time for the draws, before and after, from the prelude cost test's world. See Landed.

## Landed

Lands with ticket 02 (user ruling: stacked, the prelude cost test stays red until 02).

Draws on the prelude cost test's large world (88,524 characters, minimum of 25 runs, in-process):

| | Build | Stringify | Clone | Total |
|---|---|---|---|---|
| Before (structure) | 0.003 ms | 0 | 0.293 ms | **0.296 ms** |
| After (string) | 0.003 ms | 0.071 ms | 0.009 ms | **0.083 ms** |

The draws save about 0.21 ms of the 1.8 ms the spec's profile added. The prelude cost test printed 5.2 ms empty and 7.1 ms large (1.37×) on one run after this ticket. That is under the 1.5× limit, but the spec's ≤1.3× bar needs ticket 02.

Review: the diff is under 100 lines and the effort is medium, so I read it myself instead of starting the two review agents.

**Not verified:** the ≤1.3× bar and CI's next 3 runs (they belong to the spec, after ticket 02). The Worker-path times (Seam 3) belong to a later ticket.

**For you:** nothing a player can judge. Roll results are byte-for-byte the same draw.
