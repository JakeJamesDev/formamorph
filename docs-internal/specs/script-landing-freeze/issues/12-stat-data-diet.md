# 12: Stat Data Diet

Status: ready-for-agent
Blocked by: 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: stat data dropped from a run that reads it changes landed values silently; only a coverage test can see it.

**What to build:** A run carries only the stat data its code can reach, by the same name scan as the prelude diet (Q19). On the few-huge-Scripts fixture the stat data is 147 KB and 12.3 ms of every run, more than the whole prelude diet saves there. Any dynamic reach keeps the full stat data.

- [ ] The scan picks the stats a run can reach: by name, through `self` and the owner stats, and through any helper that walks all stats; a run that walks all stats keeps them all.
- [ ] The prelude coverage test extends to stat data: every bundled world's Scripts and the coverage fixture land the same results with the stat diet as without it. A stat dropped from a run that reads it fails the test.
- [ ] Writes to a stat the run did not read still land as today.
- [ ] The Landed section records per-run evaluation time on both fixtures before and after.
