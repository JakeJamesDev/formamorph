# 04: Backup After Library Changes

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a timer and a change signal over named write points, with every rule settled in the spec and testable with a fake clock.

**What to build:** a library change schedules an auto backup, so a long session is protected before the app closes (spec, Auto backup module, Triggers and Library-write signal; Q14).

- [ ] The write points raise one library-write signal: the save record helpers, the world library writes, the library store, profile merge, and the restore.
- [ ] The restore runs in a worker, so the signal travels over a `BroadcastChannel`, and a finished restore schedules a backup.
- [ ] A backup runs once 10 minutes pass with no further write, or once the oldest unsaved change is 60 minutes old, whichever comes first.
- [ ] At most one backup runs per hour.
- [ ] Module tests with a fake clock: quiet window, max wait under a write every turn, and the hourly cap.
