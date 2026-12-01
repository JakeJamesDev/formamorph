# 02: App-Level Session, Counts and Updates

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: moves many listeners and polls out of the main menu without changing behavior; ordering and cleanup bugs are easy to miss.

## What to build

The work that must run on every screen leaves the main menu for App-level owners: auth session listeners (ended, changed, adopted, sign-in succeeded) and the profile check; unread message, follow, feedback and staff counts; the active-events poll and its announceable events; the update checker and its download progress. The main menu reads their results. Nothing a player sees changes.

## Acceptance criteria

- [x] Signing out elsewhere updates the menu and closes its Profile dialog, as today. App-shell test. `App.owners.test.tsx` "drops the account and closes Profile…".
- [x] Unread, follow, feedback and staff badges show the same counts as today, fetched by the App-level owner. App-shell test with mocked services. "shows each badge count, read by one owner".
- [x] The events poll and the update check run once per interval regardless of which view mounts, and the menu remounting after a game does not re-run the update check's reset. App-shell test. "polls events and checks for updates once across a game round trip"; "keeps polling during a game…".
- [x] Download progress from the update bridge reaches What's New across a menu remount. App-shell test. "carries download progress across a menu remount" (progress sent mid-game).
- [x] The main menu no longer holds any of these effects. Diff read: MainMenu reads `useSession` and `useCommunityCounts`; WhatsNewHost reads `useAppUpdateChecker`.
- [x] Each moved owner has a guard proved to bite by reinstating the menu-owned version (double fetch or missed listener). Owners scoped to the menu: 3 tests red. Owners doubled in the menu: 4 red, `/auth/me` read twice. No generation bump on sign-out: Profile test red. Toast hold off: toast shows mid-game. Contests read freshness-gated: poll test red.

## Landed

**Not verified**
- None. No live check against the real community server; the owners were exercised through the App-shell harness only.

**For you**
- With unread messages waiting, launch, play a game and return: the "You have N unread messages" notice shows once per launch, not after every game (T02-1).
- Every events poll now also reads the slim events list, about one extra request per client every 5 minutes (T02-2). Worth a glance at server load.
