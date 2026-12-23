# 05: World Doctor Settles Defaults Like the Game

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The false and missed reports were reproduced, and the World Doctor rule tests check both directions.

**What to build:** World Doctor reports a default trait as off only when no new game starts with it. Starting items, Default Time and Default Weather count (Q1; spec, The readers).

- [ ] World Doctor settles default traits through Setup Gates, once per persona choice and for each of the two sets of gate targets it checks today.
- [ ] A default trait that a starting item opens is not reported. One that a starting item closes is reported. The same two cases hold for Default Time and Default Weather.
- [ ] The finding for a trait group that starts below its minimum uses the same result. One case covers a group whose only default needs the world's Default Time.
- [ ] World Doctor's other gate checks keep the authored starts, and their findings do not change.
- [ ] The findings of each bundled world are compared before and after. The Landed section lists each difference with its cause.
- [ ] Docs: the Test Bench page's World Doctor section, where it describes these two findings. One changelog fragment.

Ticket 03 can run at the same time. Both read the setup stats. The one that lands second removes their old export.
