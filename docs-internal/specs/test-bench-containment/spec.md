# Spec: Test Bench Containment

Status: done
Status note: Closed 2026-12-10. Tickets 01–05; last landing 73be85e18. Review: spec text corrected. 5 gaps deferred to the backlog. Gates green on 2026-12-10.
Spec session: test-bench-containment — spec

A bug in one **World Doctor** rule must show as a visible error, never as a freeze or a crash. The **Test Bench** pass gets a deadline, recovers from a stuck rule, isolates each rule, and never moves a failed pass to the main thread.

## Problem Statement

Authors keep hitting hard freezes and crashes in the Test Bench. A normal bug is acceptable: an author reports it and we fix it. A freeze or a crash is not.

- On a world with long runs of escaped backslashes in script strings, the Issues list stays on "Checking..." forever and one CPU core stays busy. One author reported that the app froze when the World Editor or the Test Bench opened.
- The latest cause is a rule regex that backtracks exponentially. Before it, at least six other fixes closed one cause each: a worker that died on big worlds, a worker that failed to load, a rescan on the main thread at teardown, a blank stat descriptor, a slow image decode, and a missing embedding timeout.
- Each fix closed one input. None added a limit at the runner, so the next bug is again a freeze or a crash.

The structural gaps:

1. **No deadline.** The worker client rejects only when the worker reports an error. A pass that never returns waits forever, and later passes queue behind it.
2. **Fallback to the main thread.** After any worker failure, the runner reruns the same world on the main thread, for the rest of the session. The input that broke the worker then freezes the editor.
3. **No rule isolation.** The pass runs every rule in one call. One rule that throws fails the whole pass. The failure is rethrown during the World Editor's render, outside the Test Bench panel's error boundary, so the whole editor goes down.
4. **Exponential regexes.** Three rule regexes let a backslash match two ways inside a quoted string. Cost doubles per escaped backslash.

## Solution

- The Bench worker reports which rule it is running. If it goes silent past a deadline, the runner terminates it, starts a new one, and runs the pass again without that rule. The author sees every other finding, plus one finding that says the skipped check timed out.
- A rule that throws gives one finding that says the check failed. Every other rule still runs.
- If the whole pass fails, the Issues list shows an error line and a Check Again button in place of "Checking...". The editor stays usable. No pass runs again on the main thread.
- Failure findings show in every mode and offer Copy Details for a bug report, with no world content.
- The three rule regexes become linear. A lint rule and a time-budget test guard against new ones.

## Rulings

- **Q1.** Scope is the Bench runner and the World Doctor rule pass. QuickJS in a worker, author regex keywords in the Triggers trace, and the regex lint warnings outside the Test Bench are follow-ups (Out of Scope).
- **Q2.** The deadline is an opt-in timeout per request in the shared worker client. On expiry the client terminates the worker and rejects with a timeout error. Other workers can adopt it later.
- **Q3.** A whole-pass failure (timeout with no rule named, worker death, load failure) shows an error line and Check Again in the Issues list. The next world edit also retries with a new worker.
- **Q4.** A rule that throws or times out is skipped, and the pass shows every other rule's findings plus one failure finding for it.
- **Q5.** The worker posts "starting rule X" as progress. On a timeout the runner restarts the worker, reruns the pass without rule X, and shows a "timed out" finding for X.
- **Q6.** The deadline is a heartbeat: time since the last progress message, so a big world with healthy rules never trips it. Amended after review: the number comes from a synthetic world with a lot of text at the publish size limit, measured on the slowest shipped target, with a wide margin. The bundled worlds hold only 0.07–0.20 MB of text, so they are not the worst case. The ticket records the measurement.
- **Q7.** Where no Worker exists, the pass runs in-thread with per-rule isolation. A hanging rule cannot be stopped there. Every shipped target has Worker.
- **Q8.** eslint-plugin-regexp's `no-super-linear-backtracking` and `no-super-linear-move` are errors in the Test Bench code and warnings elsewhere. The time-budget test is the guard for shapes the plugin misses.
- **Q9.** A timed-out rule stays skipped for that world for the rest of the editor session. Its finding stays. Check Again retries it.
- **Q10.** Failure findings show in every mode, Simple included, even when the rule itself is Advanced only.
- **Q11.** Failure findings offer Copy Details. Amended after review: rule id, error name or "timed out", the stack frames without the message line, and the app version. The error message is left out, because V8 messages quote their input. No world content.

## User Stories

1. As an author, I want the Issues list to finish or show an error, so that it never stays on "Checking..." forever.
2. As an author, I want the World Editor to stay usable when a check breaks, so that I can keep working and save.
3. As an author, I want every other check's findings when one check breaks, so that one bug does not hide all my issues.
4. As an author, I want a finding that names the check that timed out, so that I know the list is incomplete.
5. As an author, I want a finding that names the check that failed with an error, so that I know the list is incomplete.
6. As an author in Simple mode, I want to see a failed check even when it is an Advanced check, so that I am never told my world is clean when it was not fully checked.
7. As an author, I want Copy Details on a failure finding, so that I can paste a useful bug report.
8. As an author, I want Copy Details to leave out my world content, so that I can share it without leaking unreleased work.
9. As an author, I want a Check Again button after a failure, so that I can retry without reopening the editor.
10. As an author, I want a timed-out check to stay skipped while I keep editing, so that each edit does not wait out the deadline again.
11. As an author, I want my next edit to retry after a whole-pass failure, so that a passing glitch clears by itself.
12. As an author of a large world, I want healthy checks never to time out, so that size alone never gives me false failures.
13. As an author, I want no check to run on the main thread after the worker fails, so that a bad input cannot freeze typing.
14. As an author whose scripts build regex patterns in quoted strings, I want the Bench to stay fast, so that I don't have to rewrite my scripts.
15. As an author with a regex literal that holds an apostrophe, I want the Bench to stay fast, so that normal script code is safe.
16. As an author, I want the same findings as today on a normal world, so that the fix changes nothing I rely on.
17. As an author, I want CPU use to drop when a check is stopped, so that a stuck check does not drain my laptop.
18. As an author who closes the editor during a pass, I want the pass dropped quietly, so that closing never shows an error.
19. As a developer, I want a check that throws to become a finding, so that a rule bug never reaches the editor's error boundary.
20. As a developer, I want the timeout finding to name the rule, so that a bug report points at the code.
21. As a developer, I want a timeout option in the shared worker client, so that other workers can get a deadline with one argument.
22. As a developer, I want lint to flag the classic backtracking regex shapes in Test Bench code, so that new ones fail the gates.
23. As a developer, I want a time-budget test on adversarial input, so that any slow rule fails CI, whatever its regex shape.
24. As a developer, I want that test proven to fail on today's regexes, so that I know it bites.
25. As a developer, I want per-rule timing in DEV, so that I can see which rule is slow before it times out.
26. As a developer, I want the worker's world mirror rebuilt after a restart, so that the new worker checks the full world and not a partial patch.

## Implementation Decisions

- **Worker client timeout.** The shared worker client takes an optional per-request timeout. Any message for that request (progress or reply) restarts its timer. On expiry the client terminates the worker, drops the instance, and rejects every pending request with a distinct timeout error that carries the last progress value. Calls without the option behave as today.
- **Bench worker progress by phase.** The worker reports each phase as progress: `received` when the request's turn in the worker's queue starts, one `rule:<id>` before each rule, and `bytes` before the byte count. The language load and the mirror update fall under `received`.
- **Bench runner.**
  - **Single flight.** At most one request is in flight. An edit during a pass replaces the queued world; when the pass settles, the runner sends the latest world if it changed. A result or failure for a stale ticket is dropped, never shown and never thrown.
  - Sends each pass with the heartbeat timeout and an optional set of rule ids to skip.
  - **Timeout in a rule phase:** records that rule as skipped for this world's session, restarts the worker, resets the world patcher so the next request carries the full world, and reruns without the skipped rules. It repeats while each timeout names a new rule, up to 5 reruns, then fails the whole pass. Worst-case wait: 6 heartbeats.
  - **Timeout in any other phase, and any other failure:** returns a failed result. It never calls the in-thread pass while a Worker exists.
  - The in-thread pass is used only when Worker is undefined, and it uses the same per-rule isolation. In practice this path serves the jsdom tests, which have no Worker.
  - After teardown, a rejected pass is dropped quietly, as today.
- **Rule isolation.** The rule pass runs each rule in its own try/catch. A throw becomes one failure finding for that rule. It accepts a set of rule ids to skip, and a timeout finding is added for each skipped rule. In DEV it logs each rule's time.
- **Failure findings.** A failure finding has its own rule id, `bench-check-failed`, and a `failedRuleId` field that names the rule. Its severity is error, and it names the kind: failed or timed out. Its own id gives it no Fix button and keeps it out of Simple mode's fold for Advanced rules. It carries the Copy Details payload from Q11, built in the worker with the existing stack-frame helper of Error Details.
- **Failure row (ticket 03 rulings).**
  - The headline names the check by the rule's own one-count summary text. If that text cannot be built, the headline names no check. The rule id goes only in Copy Details.
  - Failures group into one `bench-check-failed` row with a count, like other rules. With one failure the headline names it. Copy Details copies one block per failure.
  - Copy Details is a row button that writes the payload to the clipboard with the usual copy toast. No dialog. The row lists no world items.
  - The row keeps Dismiss. The dismissal key includes the failed rule ids, so a different failure shows again.
  - DEV only: the rule pass throws inside rule X when the world's name is `__benchThrow:<ruleId>`. It works in the worker and in-thread, and it is compiled out of production.
  - The DEV timing log is one debug line per pass: the total and the 5 slowest rules.
- **Stuck-rule recovery (ticket 05 rulings).**
  - The skip set lives in the Bench runner and dies with it. If the World Editor switches worlds without a remount, the skip set is keyed on the world id.
  - The timeout that ends the rerun loop records its rule too, so the next edit skips all of them and recovers. Check Again clears them all.
  - The heartbeat is measured in desktop Chromium on the synthetic world, times 4 for Android and low-end devices, plus a wide margin. The Android measurement is a For-you item.
  - The worker posts progress again after the UI-language load, so a slow catalog load and the mirror update each get their own heartbeat. A hang in either is still a whole-pass failure.
  - The runner reads the id after `rule:` without checking it against the rule list.
  - The `bench-check-failed` row gets a Check Again button beside Copy Details when any of its failures timed out. It calls the same Check Again as the failed state and reuses its text.
- **Lint scope (ticket 02 rulings).**
  - The error scope is the whole Test Bench folder, test files included, plus each direct import of the rule pass whose called functions run a regex. A deliberately slow test fixture takes an inline disable with a reason.
  - The entity-match module is in scope, because the Triggers trace calls its regexes on world text. Its three flagged regexes are rewritten with same-matches tests, and play's mention tagging must match exactly as before.
- **Failed state (ticket 04 rulings).**
  - The flask badge shows the failed state with the existing corner-dot pattern of the Design System (accessible name and tooltip), in the destructive color. The color is a For-you item for the user.
  - The failed state drops the last pass's findings. The error line and Check Again sit at the top of the Issues list. The rows outside the pass (world size, layered sizes, mask aspects, sources, script check) still show under it.
  - Single flight changes one number in the teardown test: one request in flight, not two. Its other assertions stay.
  - On the no-Worker path, a pass that throws also gives the failed state, never the error boundary.
  - DEV only: a world named `__benchFail` fails the whole pass, for the failed-state frames. It is compiled out of production.
  - A UI Language change counts as an edit and retries with a new worker. Check Again shows wherever the Issues list shows: the popover and the panel.
- **Pass result.** The Bench pass result gains a failed state. The Issues list and the count badge render that state as an error line with Check Again, in place of "Checking...". The pass never throws into render. The failed state keeps the last known byte count, so the Media size meter and the world size check still report.
- **Check Again** clears the session's skipped rules and reruns the pass with a new worker.
- **Heartbeat value.** Set as Q6 says: from the slowest single rule on a synthetic world with a lot of text at the publish size limit, with a wide margin. The ticket records the measured number and the chosen one.
- **Regexes.** The three quoted-string regexes in the rule pass take the body `(?:\\.|(?!\1)[^\\\n\r  ])*`. The plain branch excludes a backslash and line ends, so the scan is linear and a string still never spans lines. A 200k-string fuzz differs from today's form only on a malformed backslash right before the closing quote.
- **Lint.** Add eslint-plugin-regexp. Its two backtracking rules are errors for the Test Bench code and warnings elsewhere. "Test Bench code" includes the modules the rule pass imports regexes from outside the Test Bench folder. Every error there gets fixed in this effort, and every rewritten regex gets a same-matches test.
- **Copy.** All new user-facing text follows the Writing Guide. Placeholder words in this spec are not copy.

## Testing Decisions

A good test drives a public seam with real inputs and asserts what the author or the caller sees. It never reaches into private state. Each guard is proven by putting the bug back and watching the test fail.

- **Bench runner seam** (main seam). Use the FakeWorker in the existing runner test, extended to post per-rule progress and to hang on a named rule. Cover:
  - a hang on rule X gives every other finding plus a timed-out finding for X;
  - X stays skipped on the next edit, and Check Again retries it;
  - worker death and load failure give the failed state, and no pass runs in-thread;
  - a rejected pass never throws into render;
  - the restarted worker gets the full world;
  - teardown drops a pass quietly.
  The existing test that asserts the main-thread fallback changes to assert the failed state.
- **Rule pass seam.** Call the pure rule pass with a world where one rule throws, and assert one failure finding plus every other finding.
  - **Time-budget test:** a world with long backslash runs, an unclosed quoted string, a regex literal with an apostrophe, and many scripts, with adversarial strings in its string fields. Assert the pass finishes under a budget of at least 10× the linear time. Prove it fails on today's three regexes. Size the input so today's form takes 2–5 s: a test timeout cannot stop a running regex, so a larger input hangs the gate.
  - **Same-matches test:** the captured stat names on normal comparisons stay the same: both orders, escaped quotes, template literals, optional `?.name`, an unrelated string first, a multi-line template literal, and an apostrophe in a comment.
  - **In-thread isolation:** the no-Worker path gives the same failure findings as the worker path.
  - Prior art: the existing rule tests and the pin-conflict load test.
- **Worker client seam.** In the client's own test, assert that the timeout rejects after silence, that progress restarts the timer, that the worker is terminated and the next call builds a new one, and that a call without the option is unchanged.

## Out of Scope

- **QuickJS in a worker.** The QuickJS interrupt does not stop a regex. A rerun of the probe showed `/^(a+)+$/` running 2.7 s under a 1 s interrupt, and it ran past 120 s on longer input. An author script can still freeze the main thread through Check Scripts, Test Code, or a turn in play. Needs its own spec.
- **Author regex keywords.** Regex dictionary keywords run with no limit on the main thread in the Triggers trace and in play. Needs its own spec.
- **Regex lint warnings outside the Test Bench.** About 120 warnings across the rest of the app. A follow-up triage.
- **Other workers adopting the timeout.** Each needs its own deadline decision.
- **Main-thread Bench memos.** The Test Bench hook runs during the World Editor's render, outside the panel's error boundary. Its memos run on each edit even with the Bench closed: script count, world size, layered sizes, mask aspects, the in-play world, and the trigger trace. A throw there still takes down the editor, and a slow one still freezes it. Story 2 is met for the rule pass only.
- **Out-of-memory.** Whether a worker that runs out of memory kills only itself or the whole tab is unverified. This effort does not cover it.

## Further Notes

- The bug report that started this effort measured the current regex at 12 s for one line with 20 escaped `\w+` pieces. The linear form was about 1 ms.
- Repo measurement 2026-12-10: eslint-plugin-regexp 3.3.3 flags `/^(a+)+$/` but not the escape-alternation shape `(?:\\.|(?!\1).)*`. It reports 144 findings in 63 non-test files across the app. Ticket 02 measured none in the rule pass itself: an earlier count of 22 there included unrelated lint rules.
- An adversarial review and a mediator checked this spec on 2026-12-10. Their verified findings are folded in above. Two objections were dropped as opinion against Q3 and Q9: stop retrying after two failures, and retry a skipped rule once before the skip sticks.
- A progress message posted before a busy loop in a worker arrived in 17–27 ms, and the main thread's timer still fired during the loop. That was measured in Node worker threads; browsers are unverified, and the first ticket confirms it.
- Ticket 05 set the heartbeat to 20 s: the slowest rule took 2.5 s on a 106 MB text-only world in desktop Chromium, ×4 for slow devices, ×2 margin. One stuck check shows after about 20 s; the full rerun loop takes about 2 minutes.
- Ticket 05's end-to-end check found that several trait rules grow faster than linear with traits per group. A world with large trait groups now gets timed-out rows instead of a hang. Making those rules fast is a separate follow-up.
- Ticket 02 moved ESLint to 9.39.5, which eslint-plugin-regexp 3.3.3 needs.
- A world author can work around the current bug by writing long patterns as regex literals and an apostrophe as `\x27`.
