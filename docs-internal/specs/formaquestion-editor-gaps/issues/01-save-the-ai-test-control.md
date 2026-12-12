# 01: Save The AI Test Control

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because a wrong answer key or a lost control body hides from the gates, and no later ticket can save the control again once the pages change.

## What to build

The world-question probe can ask about an open item that the question does not name. It gets the questions for this whole effort, with their answer keys, and the request bodies that the app sends for them today.

- **Open screen:** an editor case can set an open Surface and a focus.
- **Cases:** three different questions for each of the 14 fact groups in the spec's Testing Decisions. Two more groups, also three questions each, run with an item open: questions about the app, and questions about another item.
- **Test worlds:** use the bundled worlds where they hold the fact. Where none does, add a small fixture world for the probe only. Do not edit a bundled world.
- **Control arm:** the bodies from the build before this effort, saved to a tracked fixture file with the commit they came from. A run sends them in the same batch as the live arm. A library case saves what the app sends today, which is no world.
- **Scoring:** a pooled score and a score per group, with the Q8 bar. The "not listed" group passes when the answer does not claim "none" for a fact the page leaves out.

Some focus kinds do not exist in the app yet. Their cases name the item's kind and id, and the later ticket that adds the kind connects them. The saved body is what the app sends today with that panel open.

This ticket changes no app behavior.

Spec: Q8; Testing Decisions, World-question probe.

## Acceptance criteria

- [x] Each of the 14 groups has three questions, and no question names the open item
  - `world-question-open-cases.test.ts`: counts the questions of each group, and checks each question against the open item's stored name.
- [x] The two extra groups have three questions each, with an item open
  - Same test file: every `app` and `other-item` case has an open item.
- [x] Each case has a fixed answer key, and a test checks each key against its world's own data
  - Same test file: each key matches text read from its world, not from its question. A list key must hold every name on the list. `world-question-score.test.ts` runs the keys on right and wrong answers.
- [x] The control bodies are in the repo with their commit, and the control arm sends them unchanged
  - `testing/baseline/world-question-control.json`, from `d3d3138c1`: five passes of 48 questions, 90 different requests, a SHA-256 for each. `world-question-control.test.ts` reads the sent body: only the model, streaming and reasoning differ.
- [x] The report gives the pooled score, each group's score, and pass or fail against the Q8 bar, with tests for each side of the bar
  - `world-question-bar.test.ts`: 189 and 188 of 210, 12 and 11 of 15, an extra group at its control and one lower.
- [x] A smoke run on the default cloud model finishes with one run per question, and its scores are in the ticket
  - 96 requests in 260 s, 0 failed. Scores are below.

## Landed

Run it with `npm run probe:world-open` (5 runs, both arms, about 22 minutes at `--parallel 6`, from the smoke run's pace). `--runs 1` is the smoke run. `--only` takes a case id or a group. `--rescore <run folder>` scores a saved run again and asks nothing. Runs open in the Probe Viewer.

**Smoke run** `world-question-open/2026-12-12T02-23-32-718Z`, default cloud model, 1 run per question. Each cell is the correct answers of 3.

| Group | Live | Control |
|---|---|---|
| Open item | 2 | 2 |
| Corrected | 1 | 0 |
| Not listed | 3 | 3 |
| Placeholders, Conditions, Entry matching, Modifiers, Effects, Openings, World details, World Options, Used by, Tab list, Library | 0 each | 0 each |
| **Pooled** | **6 of 42 (14%)** | not scored |
| App questions | 3 | 3 |
| Another item | 3 | 3 |

This is the expected start: live and control are the same build. One run gives no bar verdict.

**Later tickets**

- Set the `null` of your kind in `FOCUS_KIND_OF` (`world-question-open-cases.ts`) when the app gets that focus kind. No case opens a dictionary book, so ticket 08 adds that kind.
- Do not change a question, a tab or an open item. The control holds the old one. Its test catches a changed question, but not a changed tab or item. The control cannot be saved again after `src` changes. An answer key can change: rescore the old run.
- **Page facts alone may not reach 90%.** I put each case's true facts in a plain section at the start of the `<world>` block. The default model answered 45 of 90 and recited the guide for the rest. With the facts in a short prompt and no guide, it answered 123 of 135. Ticket 02 should test where the open item sits in the request before the other pages are built.
- The app sends an open entity's raw stored name, so a name made of a placeholder goes out as a `{{ph:…}}` token. Case `fixed-name` shows it.

**Also changed**

- Every probe that uses `help-probe-shared.ts` failed before this ticket, because no probe started i18n. The module now starts it with the English catalogs.

**Not verified**

- No five-run batch ran, so the bar has no verdict on real answers yet.
- `npm run typecheck` does not cover `testing/`. I checked the new files with a temporary config. The older `world-question-probe.cli.ts` and `world-question-cases.ts` have type errors from before this ticket.
- The probe command's own report code has no test. I read its output on both smoke runs.

**For you**

- Nothing to check in the app. No app code changed.
