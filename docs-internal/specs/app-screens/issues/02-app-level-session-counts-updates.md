# 02: App-Level Session, Counts and Updates

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: moves many listeners and polls out of the main menu without changing behavior; ordering and cleanup bugs are easy to miss.

## What to build

The work that must run on every screen leaves the main menu for App-level owners: auth session listeners (ended, changed, adopted, sign-in succeeded) and the profile check; unread message, follow, feedback and staff counts; the active-events poll and its announceable events; the update checker and its download progress. The main menu reads their results. Nothing a player sees changes.

## Acceptance criteria

- [ ] Signing out elsewhere updates the menu and closes its Profile dialog, as today. App-shell test.
- [ ] Unread, follow, feedback and staff badges show the same counts as today, fetched by the App-level owner. App-shell test with mocked services.
- [ ] The events poll and the update check run once per interval regardless of which view mounts, and the menu remounting after a game does not re-run the update check's reset. App-shell test.
- [ ] Download progress from the update bridge reaches What's New across a menu remount. App-shell test.
- [ ] The main menu no longer holds any of these effects.
- [ ] Each moved owner has a guard proved to bite by reinstating the menu-owned version (double fetch or missed listener).
