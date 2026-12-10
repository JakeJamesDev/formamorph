# 01: Make The Rule Regexes Linear

Status: ready-for-agent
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

- [ ] A same-matches test covers both comparison orders, escaped quotes, template literals, optional `?.name`, an unrelated string first, a multi-line template literal, and an apostrophe in a comment. It passes on the old and the new regexes alike, except where the spec records a deliberate difference.
- [ ] A time-budget test runs the full rule pass on a world with long escaped-backslash runs, an unclosed quoted string, a regex literal with an apostrophe, and many scripts. It finishes under its budget.
- [ ] The time-budget test fails with today's three regexes put back. Record the old and new times in the Landed section.
- [ ] A changelog fragment names the fix: the Test Bench no longer hangs on scripts with many backslashes.
