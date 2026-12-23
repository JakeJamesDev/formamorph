# 05: World Doctor Settles Defaults Like the Game

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The false and missed reports were reproduced, and the World Doctor rule tests check both directions.

**What to build:** World Doctor reports a default trait as off only when no new game starts with it. Starting items, Default Time and Default Weather count (Q1; spec, The readers).

- [x] World Doctor settles default traits through Setup Gates, once per persona choice and for each of the two sets of gate targets it checks today. (`SetupGates.over`; the "closes" tests fail when the second set skips it.)
- [x] A default trait that a starting item opens is not reported. One that a starting item closes is reported. The same two cases hold for Default Time and Default Weather. (`rules.test.ts`, "reads what a new game starts with")
- [x] The finding for a trait group that starts below its minimum uses the same result. One case covers a group whose only default needs the world's Default Time. ("counts a group as met…", seen to fail before the fix)
- [x] World Doctor's other gate checks keep the authored starts, and their findings do not change. (`rules.test.ts`, 549 pass)
- [x] The findings of each bundled world are compared before and after. The Landed section lists each difference with its cause. (temporary test over all eight worlds)
- [x] Docs: the Test Bench page's World Doctor section, where it describes these two findings. One changelog fragment. (`docs/Test-Bench.md`, `setup-gates-05.md`)

Ticket 03 can run at the same time. Both read the setup stats. The one that lands second removes their old export.

## Landed

Bundled worlds: no finding differs in any of the eight.

- World Doctor already read Default Weather, so that case passed before the fix. It now guards it.
- Both checks use no Drawn Opening (spec D2). This keeps today's findings in the app.
- `setupStatsOf` stays exported: `inPlayWorld.ts` and the Test Bench opening still call it.
- Review: my own read, not the two agents (80 changed lines, effort medium).

**Not verified:** nothing.

**For you:** nothing.
