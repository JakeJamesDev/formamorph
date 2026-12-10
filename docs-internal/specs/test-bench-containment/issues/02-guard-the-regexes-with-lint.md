# 02: Guard The Regexes With Lint

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: mechanical regex rewrites, but each one can change what a rule matches. A same-matches test per rewrite lets the gates catch a miss.

## What to build

A developer who writes a classic backtracking regex in Test Bench code gets a lint error before it ships.

- Add eslint-plugin-regexp (dry-run the install from the worktree first). Its `no-super-linear-backtracking` and `no-super-linear-move` rules are errors for the Test Bench code and warnings elsewhere (Q8).
- "Test Bench code" includes the modules the rule pass imports regexes from outside the Test Bench folder.
- Fix every error in that scope. Each rewritten regex keeps its matches and gets a same-matches test.
- The warnings elsewhere stay as they are. Their triage is out of scope.

## Acceptance criteria

- [ ] The lint config makes both rules errors for the Test Bench folder and for each helper module the rule pass imports regexes from. List those modules in the Landed section.
- [ ] The same two rules are warnings for the rest of `src`.
- [ ] Lint over the Test Bench scope reports no errors from either rule.
- [ ] Each rewritten regex has a same-matches test that passes on the old and the new form.
- [ ] Putting a classic shape such as `/^(a+)+$/` into a Test Bench file makes lint fail.
