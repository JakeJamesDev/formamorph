# 04: Backup After Library Changes

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Default rule: a timer and a change signal over named write points, with every rule settled in the spec and testable with a fake clock.

**What to build:** a library change schedules an auto backup, so a long session is protected before the app closes (spec, Auto backup module, Triggers and Library-write signal; Q14).

- [x] The write points raise one library-write signal: the save record helpers, the world library writes, the library store, profile merge, and the restore. (libraryWriteSignal.test.ts: restore, merge; write sites read in the diff)
- [x] The restore runs in a worker, so the signal travels over a `BroadcastChannel`, and a finished restore schedules a backup. (signal test: channel both ways, restore once, also after a failed write)
- [x] A backup runs once 10 minutes pass with no further write, or once the oldest unsaved change is 60 minutes old, whichever comes first. (autoBackup.schedule.test.ts: quiet window, 60 min under a write every turn)
- [x] At most one backup runs per hour. (schedule test: hourly cap, failed attempt, restart)
- [x] Module tests with a fake clock: quiet window, max wait under a write every turn, and the hourly cap. (13 tests; the cap, max wait and mid-build rule each go red when broken)

## Landed

Reviewed against Base by two reviewer agents (standards, spec); findings folded in.

**Not verified**
- Two app windows at once: both would arm the same timer, and the hourly cap is read from the listing only when each pass runs. If desktop allows a second window, both could write inside one hour. Not tested, not handled.
- Avatar thumbnail backfill (derived data on an existing record) raises no signal.
- The signal does not wait for a restore in progress; ticket 06 holds passes while a restore runs.

**For you**
- Play a few turns on desktop with auto backups on, wait 10 minutes, and check `Documents\Formamorph\Backups` for one new file. Keep playing: a second file appears at most an hour later.
