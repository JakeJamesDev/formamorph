# 04: Client Retry on 413

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: medium because the scope is clear and the fake-proxy transport tests check the whole result; Opus is the default.

## What to build

When the server still refuses a Formamorph AI call for the window, the client trims once more and retries once, so a small miscount never reaches the player.

- On a 413 `window_exceeded`, the stream request reads the server's estimate and ratio from the refusal, calls the fit callback with that overage, and resends once when the body got smaller.
- The retry lives per send in the stream request, so it never stacks with the schema fallback.
- A second refusal, or a retry refused for the rate limit, surfaces as that refusal. A refusal without an estimate (an older server) does not retry.

## Acceptance criteria

- [x] A 413 with an estimate over the window trims and retries once, and the retry succeeds. *"trims to the server's estimate and retries once, and the retry answers" in `requestTransport.hosted.test.ts`, which also checks that the AI context shows the retried messages.*
- [x] When trimming does not make the body smaller, the refusal surfaces and nothing retries. *"surfaces the refusal and sends nothing more when the trim is no smaller"; the AI context never shows the unsent rebuild.*
- [x] A second 413 surfaces the refusal; a rate-limited retry surfaces that. *"surfaces a second window refusal" and "surfaces a rate limit on the retry".*
- [x] A refusal without an estimate does not retry. *"does not retry a refusal that carries no estimate".*
- [x] A schema-fallback request with a window refusal sends at most two requests for the window path. *"sends at most two requests for the window when the request carries a schema fallback": schema pass, text pass, one retry.*
- [x] Each guard bites: retry when not smaller, and that test goes red; retry twice, and the second-413 test goes red. *Ran both mutations: `<` → `<=` turned the not-smaller test red; dropping the once-only check turned the second-413 and schema tests red. The capture fix bites too: adopting a fit before it is sent, or not announcing a pre-send fit, each turned one test red.*

## Landed

**Not verified**

- None.

**For you**

- No player-facing step. A refused call that a smaller prompt fixes now just answers. You see it only as the absence of the window toast in long hosted games. There is no new changelog line: the In Progress lead "Long games on Formamorph AI keep going instead of stopping with a window error" covers it.
