# 08: Persist and Download Reminder

Status: ready-for-human
Blocked by: 03, 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Judgment: the download reminder is new player-facing copy.

**What to build:** the app asks the browser to keep its storage, and players with no backup outside the app get a reminder every 7 days to download one (spec, Startup, Download reminder; Q2, Q12, Q15, Q18).

- [x] At startup the app calls `navigator.storage.persist()` where the API exists. `src/App.tsx` already did this since 2.4.0; read, not changed.
- [x] On web, and on Android 10 and older, a reminder shows 7 days after the later of: first launch, the last manual backup download, the last dismiss. `BackupReminder.test.tsx`, `appAutoBackup.reminderPlace.test.ts`; in the browser on web.
- [x] The reminder never shows while the library has nothing to write. `BackupReminder.test.tsx`; in the browser with only the default worlds.
- [x] The slider from ticket 03 drives it: Off turns it off, any count turns it on. `BackupReminder.test.tsx`. On web the control is a checkbox (user ruling): `SettingsModal.autoBackup.test.tsx`.
- [x] The reminder has a button that opens Backup & Restore and a dismiss that snoozes it 7 days. `MainMenu.backupReminder.test.tsx`, `BackupReminder.test.tsx`; in the browser.
- [x] RTL tests with a fake clock: first-launch anchor, snooze, Off, empty library. `BackupReminder.test.tsx`, 15 tests.
- [x] A dev-route entry opens the reminder. `#dev?view=mainMenu&modal=backupReminder`, and `&tab=app` for the Android 10 text.
- [x] Settings > Data shows the slider on web, where it drives only the reminder; its hint there says so. Ruled to a **Backup Reminder** checkbox on web that turns only the reminder on and off: `.scratch/auto-backup-08/frames/settings-web-dark-1211.jpg`.

For you: read the reminder copy in both themes.

## From Ticket 07 (6ef47e8da6)

- `BackupTarget.info()` returns `kind`. `'app'` is Android 10 and older: show the reminder there. `'shared'` never shows it.
- `getAutoBackup()` returns null on web, and the slider and status line show only when it does not. On web, show the slider without the status line.

## Landed

Reviewed by two reviewer agents (standards, spec); findings folded in.

**Not verified**

- Android on a device: the Kotlin change that reports a canceled save was not compiled or run, and the card was not seen on Android 10.
- A real device sleep: a test moves the clock without the timers. The card can show up to one hour late after a wake.

**For you**

- read the reminder copy in both themes: `.scratch/auto-backup-08/frames/reminder-web-dark-1211.png`, `.scratch/auto-backup-08/frames/reminder-android10-light-1211.png`, `.scratch/auto-backup-08/frames/reminder-web-dark-375.jpg`.
- A launch that owes the new-translation card shows no reminder. A player who never selects **Got It** on that card never sees the reminder.
