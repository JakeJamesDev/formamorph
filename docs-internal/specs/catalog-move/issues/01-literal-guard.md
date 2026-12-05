# 01: Literal Guard

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It adds a rule to the lint that every gate run goes through. A wrong scope turns unrelated gate runs red, or passes while it checks nothing.

## What to build

A lint guard that fails on inline player-facing text in every form, on a list of areas.

- Test the ESLint plugin for i18next in the mode that reads every string literal. Confirm its package identity and version from the registry first.
- **The bar:** on the Catalog Pilot's two files as they were before the move (read them from git history), the guard flags all 47 strings of the pilot's report.
- If the plugin cannot meet the bar, stop and report. Do not write a custom rule unasked.
- The guard runs in the project lint and in the changed-file lint, as the hardcoded-string check does today.
- **The area list has one line per ticket of this spec, 05 to 24,** each with its ticket number and off. The pilot's two files are on from the start. A later ticket turns on its own line only.
- **Exemptions are named** in the config: callees (console, logging, thrown developer errors), attributes (class names, ids, test ids), word patterns (keys, routes, protocol values), and one marked helper for a fixed English string such as a prompt copy.
- Developer-only paths are exempt by path: the dev router, the design-system showcase, dev fixtures, and tools behind the developer flag.
- Where the guard covers the pilot's two files, the old check stops covering them.

## Acceptance criteria

- [ ] The guard flags all 47 pre-move strings of the pilot's two files. The ticket records the run.
- [ ] The guard passes on the pilot's two files as they are today.
- [ ] The ticket reports the false alarms per file on those two files, and the exemption each one needed.
- [ ] A string of each form fails the lint when put back in a covered file: JSX text, an expression in JSX, a prop, a handler, a plain module.
- [ ] A covered file fails with a disable comment that has no reason.
- [ ] The area list holds one off line per ticket 05 to 24, and a file outside every on line gets no finding.
- [ ] The changed-file lint for a file outside every on line takes no measurably longer. Give both times from one session.
- [ ] The guide says how to exempt a string and how a ticket turns on its line.
