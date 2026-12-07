# 04: Client Retry on 413

Status: ready-for-agent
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

- [ ] A 413 with an estimate over the window trims and retries once, and the retry succeeds.
- [ ] When trimming does not make the body smaller, the refusal surfaces and nothing retries.
- [ ] A second 413 surfaces the refusal; a rate-limited retry surfaces that.
- [ ] A refusal without an estimate does not retry.
- [ ] A schema-fallback request with a window refusal sends at most two requests for the window path.
- [ ] Each guard bites: retry when not smaller, and that test goes red; retry twice, and the second-413 test goes red.
