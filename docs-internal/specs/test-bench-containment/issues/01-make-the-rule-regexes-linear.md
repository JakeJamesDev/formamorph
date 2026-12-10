# 01: Make The Rule Regexes Linear

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: a clear-scope fix with a reproduction and an in-repo example (the stat-code write scan), checked by the same-matches and time-budget tests.

## What to build

An author whose scripts build regex patterns in quoted strings, or hold a regex literal with an apostrophe, gets a fast Test Bench. The Issues list finishes in normal time instead of staying on "Checking...".

- The three quoted-string regexes in the rule pass (the two stat-name comparison scans and the body write scan) take the body from the spec's Regexes decision. A string still never spans lines.
- The captured stat names stay the same on normal code.
- A time-budget test on an adversarial world guards the rule pass against any slow rule, whatever its regex shape. Size it as the spec's Testing Decisions say, so a regression fails in seconds and never hangs the gate.

## Acceptance criteria

- [x] A same-matches test covers both comparison orders, escaped quotes, template literals, optional `?.name`, an unrelated string first, a multi-line template literal, and an apostrophe in a comment. It passes on the old and the new regexes alike, except where the spec records a deliberate difference. (`rules.quotedStrings.test.ts`, "the quoted-string scans keep their matches": 17 cases pass on both forms; the recorded difference, a backslash before the closing quote, has its own case and fails on the old form only.)
- [x] A time-budget test runs the full rule pass on a world with long escaped-backslash runs, an unclosed quoted string, a regex literal with an apostrophe, and many scripts. It finishes under its budget. ("the rule pass on adversarial scripts": 84 ms against a 1500 ms budget, 303 scripts.)
- [x] The time-budget test fails with today's three regexes put back. Record the old and new times in the Landed section. (Old 3209 ms, red; see Landed.)
- [x] A changelog fragment names the fix: the Test Bench no longer hangs on scripts with many backslashes. (`docs-internal/changelog.d/test-bench-containment-01.md`)

## Landed

Times on this machine (Node). Other sessions' load swings each figure up to about 5x.

| Test | Linear body | Old body | Budget |
|---|---|---|---|
| Full rule pass, adversarial world | 84 ms ✅ | 2868, 3209 ms; 7373 ms under load ❌ | 1500 ms |
| `NAME_THEN_LITERAL` worst case, only it put back | under 1 ms ✅ | 326 ms; 1995 ms under load ❌ | 50 ms |
| `LITERAL_THEN_NAME` worst case, only it put back | under 1 ms ✅ | 1105 ms ❌ | 50 ms |
| `BODY_WRITE` worst case, only it put back | under 1 ms ✅ | 304 ms; 5562 ms at one more pair ❌ | 50 ms |

- The full-pass budget is about 18x the linear time. The quiet old time sits in the spec's 2-5 s range.
- The full pass alone misses a revert of one regex, so each regex also has its own worst-case test.

**Not verified:** nothing.

**For you:** nothing; the fix has no visible surface beyond the Issues list finishing.
