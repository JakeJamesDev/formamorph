# 12: Restore Report Race

Status: ready-for-agent
Source: close review 2026-12-08: a restored session can report `en` before the UI Language applies
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency between the profile read and the catalog load, with a bug that has no reproduction yet; the fix must be proven by a test that fails on the old code.

## What to build

A player whose account holds `ru` keeps `ru` when the app restores their session, however the profile read and the Russian catalog load race.

- Today the restored-session check compares the account's language with `i18n.language` and reports `i18n.language`. Until the first UI Language applies, that reads `en`, so a fast profile reply overwrites `ru` with `en` and mail goes English.
- Compare and report only against the applied UI Language: wait for the first UI Language pick to finish, or read the picked tag rather than i18next's current language.
- The sign-in and register reports have the same window. Apply the same rule there.

## Acceptance criteria

- [ ] A test where the profile reply arrives before the Russian catalog resolves sends no `en` report and reports `ru` once Russian applies; it fails on the old code.
- [ ] A restored session whose account already holds the applied language sends nothing.
- [ ] Sign-in and register report the picked language, not the start language.
