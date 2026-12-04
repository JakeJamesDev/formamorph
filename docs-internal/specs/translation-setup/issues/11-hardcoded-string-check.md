# 11: Hardcoded String Check

Status: ready-for-human
Blocked by: 09
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It adds a check to the lint that every gate run goes through. A wrong scope there turns unrelated gate runs red, or passes while it checks nothing.

## What to build

A check names hardcoded user-facing strings in the areas whose text has moved to the catalog (Q12).

- Use the library's own lint command. Confirm its package identity and version from the registry first.
- A config lists the moved areas. The check is an error inside them and does not run outside them.
- The check runs as part of the project's lint, so the gates cover it with no new gate command.
- The list starts with the landing page's scripts, if the command can check them. Find out first whether it reads plain script and module files or only components, and record the answer in the ticket.
- If it cannot check the landing scripts, the list starts empty, and a fixture proves the check.

## Acceptance criteria

- [x] A hardcoded user-facing string in a listed area fails the lint, and the output names the file and the string. `hardcodedStrings.test.ts` "names the file and each string…"; with the fixture area listed, `node scripts/hardcodedStrings.mjs` printed `scripts/fixtures/hardcodedStrings/listed/Greeting.jsx:3  Hardcoded string: "Welcome back, traveler"` (and the `title`), exit 1.
- [x] The same string in an unlisted area passes. Test "passes the same string in an area that is not listed"; the CLI run on the unlisted copy printed "skipped: no file is in a listed area", exit 0.
- [x] A string that is not user-facing, such as a class name or a key, passes in a listed area. Test "passes class names, ids, test ids and keys"; it went red when `className` was made an accepted attribute.
- [x] The ticket records whether the command checks plain modules, with the run that showed it. See "Plain modules" below.
- [x] The changed-file lint for a file outside every listed area takes no measurably longer. Give both times from one session. See "Timing" below.
- [x] The developer guide says how to add an area to the list when its text moves. `src/i18n/README.md`, "Check for hardcoded strings".

## Findings

**Plain modules: not checked.** i18next-cli 1.97.0 (registry repo `github.com/i18next/i18next-cli`) reads `.js` files but flags only JSX text and JSX attribute values. Run in a scratch install: `hosting/site/{hero,hero-turn,tour}.js` plus a `plain.js` holding `const label = "Start your adventure now"` and a `textContent` assignment gave 0 issues; a `.jsx` fixture in the same run gave 2 (`Found hardcoded string`), exit 1. The source agrees: `findHardcodedStrings` in `src/linter.ts` collects `JSXText` and string literals under a JSX attribute or JSX child only. So the area list starts empty, and fixtures in `scripts/fixtures/hardcodedStrings/` prove the check. The fixture `listed/plainModule.js` pins the limit.

**Timing** (one session, `src/lib/uuid.ts` as the only changed file through `@<list>`, old and new `changedLint.mjs` alternated, 5 runs each): old 9.0 / 9.6 / 10.8 / 12.4 / 13.1 s (median 10.8), new 8.7 / 8.8 / 11.9 / 12.2 / 12.6 s (median 11.9). The ranges overlap; ESLint's own spread is about 4 s. The added step alone: `node scripts/hardcodedStrings.mjs src/lib/uuid.ts` took 158–175 ms against 159–165 ms for a bare `node -e 0`, and in `changedLint.mjs` it runs in the same process and never loads the CLI.

**Wiring** (spec session, Q1–Q3): the check runs after ESLint in `npm run lint` and in `scripts/changedLint.mjs`, with no gate-config change. Every other CLI lint check is off and listed in the guide.

**No CLI load while the list is empty:** the test "runs the changed-file entry point…" mocks `i18next-cli` to throw. End to end, `node --import <hook that throws on resolving i18next-cli> scripts/changedLint.mjs @<list of src/lib/uuid.ts>` printed "Hardcoded-string check skipped: no areas are listed." and exited 0; the same hook made a direct `import('i18next-cli')` throw.

## Landed

**Not verified:** none.

**For you:** nothing a player sees.
