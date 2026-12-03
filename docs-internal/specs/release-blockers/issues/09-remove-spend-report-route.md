# 09 — Remove the old spend report route

Type: task
Status: ready-for-human
Base: 080fe2a
Blocks: release
Repo: FormamorphServer

## Problem

The Usage tab replaces the Spend Report section of the Server tab, and it reads `/api/hosted-ai/admin/usage-report`. Builds up to 3.6.0 still read `/api/hosted-ai/admin/spend-report` from the Server tab, so the server keeps that route until the next release.

That route has no use after the next release, and it must not stay as permanent dead code.

## Clears when

- [ ] The usage report route is deployed before the release ships.
- [ ] The next release ships with the Usage tab.
- [x] `getSpendReport`, its route in `src/routes/hostedAiAdmin.js` and its test in `tests/hostedAiState.test.js` are gone from FormamorphServer. No `spend-report` or `getSpendReport` match is left in the server repo outside `migration/`, or in the client's `src/`. `HostedUsage.daySums`, which only that handler used, and the README row are gone too. The retry test in `tests/hostedAiRetry.test.js` that read `daySums` now checks the same figure on the usage report's days; it fails when the report leaves out stopped attempts.
- [ ] That server change is deployed.

## Landed

**Not verified**

- The usage report route is deployed: this session did not check production.
- The next release ships with the Usage tab: the starting session reports that v3.9.0 reads the usage report route; this session checked only that the client's current `HostedAiAdminService.ts` does.
- The server change is deployed: the deploy is the user's step.

**For you**

- Deploy FormamorphServer main. Builds up to 3.6.0 then get a 404 in the Server tab's Spend Report section.
