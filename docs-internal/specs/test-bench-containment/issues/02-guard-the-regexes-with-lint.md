# 02: Guard The Regexes With Lint

Status: ready-for-human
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

- [x] The lint config makes both rules errors for the Test Bench folder and for each helper module the rule pass imports regexes from. List those modules in the Landed section. `TEST_BENCH_REGEX_FILES` in `eslint.config.js`; `eslint.regexp.test.ts` lints a bad regex at every entry.
- [x] The same two rules are warnings for the rest of `src`. `eslint.regexp.test.ts`, "warns elsewhere in the app".
- [x] Lint over the Test Bench scope reports no errors from either rule. `npx eslint` over the folder and the helpers: 0 errors. Whole repo `npx eslint . --quiet` exits 0 after the ESLint 9.39 bump.
- [x] Each rewritten regex has a same-matches test that passes on the old and the new form. `src/lib/entityMatch.regexRewrites.test.ts` (narration cases plus 5000 fast-check runs per regex) and `src/test/stackFrames.test.ts`. Each was proven red by putting a bug back.
- [x] Putting a classic shape such as `/^(a+)+$/` into a Test Bench file makes lint fail. `eslint.regexp.test.ts`, "fails lint in …".

## Landed

Error scope: `src/lib/testBench/**` (test files included), plus these helpers:

- Direct imports of `rules.ts` that run a regex: `blueprintChips`, `imageBytes`, `mediaGallery`, `mediaIndex`, `mediaList`, `placeholders`, `placementLetters`, `statCodeNames`, `statCodeWriteScan`, `utils` (all in `src/lib/`).
- `src/lib/entityMatch.ts`: the trigger trace runs its regexes.

Fixed:

- Three `entityMatch` regexes, with exact same matches. The existing `entityMatch.test.ts` passes unedited.
- The stack-frame strip in three Test Bench tests, now the shared `src/test/stackFrames.ts`. It keeps a blank line that sits right before a frame, where the old form removed it. Failure details hold no such line.
- ESLint moved to 9.39.5 for eslint-plugin-regexp 3.3.3. That also moved js-yaml to 4.3.3 in `THIRD-PARTY-NOTICES.md`.

**Not verified**

- None.

**For you**

- None.
