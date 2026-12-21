# 08: Persist and Download Reminder

Status: ready-for-agent
Blocked by: 03, 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Judgment: the download reminder is new player-facing copy.

**What to build:** the app asks the browser to keep its storage, and players with no backup outside the app get a reminder every 7 days to download one (spec, Startup, Download reminder; Q2, Q12, Q15, Q18).

- [ ] At startup the app calls `navigator.storage.persist()` where the API exists.
- [ ] On web, and on Android 10 and older, a reminder shows 7 days after the later of: first launch, the last manual backup download, the last dismiss.
- [ ] The reminder never shows while the library has nothing to write.
- [ ] The slider from ticket 03 drives it: Off turns it off, any count turns it on.
- [ ] The reminder has a button that opens Backup & Restore and a dismiss that snoozes it 7 days.
- [ ] RTL tests with a fake clock: first-launch anchor, snooze, Off, empty library.
- [ ] A dev-route entry opens the reminder.
- [ ] Settings > Data shows the slider on web, where it drives only the reminder; its hint there says so.

For you: read the reminder copy in both themes.

## From Ticket 07 (6ef47e8da6)

- `BackupTarget.info()` returns `kind`. `'app'` is Android 10 and older: show the reminder there. `'shared'` never shows it.
- `getAutoBackup()` returns null on web, and the slider and status line show only when it does not. On web, show the slider without the status line.
