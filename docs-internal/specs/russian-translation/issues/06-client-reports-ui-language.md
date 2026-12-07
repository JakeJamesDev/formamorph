# 06: Client Reports UI Language

Status: ready-for-human
Blocked by: 01, 05
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Calls the route of ticket 05 from the existing account service; mounted tests with the network stubbed check it. After 01 because both change the UI Language change path.

## What to build

The account learns the UI Language of the device the player uses.

- The app and the account site report the UI Language at sign-in and when the player changes it.
- A failed report is silent and retries at the next sign-in or change.
- Signed-out players send nothing.

## Acceptance criteria

- [x] Tests with the network stubbed: a report at sign-in, a report on a language change, none while signed out. (`AuthService.uiLanguage.test.ts`: sign-in, registration, change while signed in, signed out, and the spec's restored-session rulings: no language, different language, same language sends nothing.)
- [x] A failed report shows no error and does not block the change. ("keeps the change and shows no error when the report fails", "keeps the sign-in when the report is refused".)
- [x] Each test fails when its behavior is reverted. (Eight mutations: login, register and change reports removed, token guard dropped, restore compare removed and forced, catch removed. Each turned the expected test red; sources restored and compared.)

## Landed

**Not verified**

- The account site reports at sign-in and on a change through the shared `AuthService` and `setUiLanguage`. No mounted site test covers it, and the site has no language picker yet. A site-only restored session reports only where a page calls `fetchUserProfile`.

- Reports are fire and forget with no ordering. A sign-in report and a change report sent close together can reach the server out of order. No test covers it.
- Any caller of `fetchUserProfile` (a rename dialog, the community refresh) also sends the compare-gated report, not only the app-start restore. No test drives the `SessionContext` restore itself.

**For you**

- None.
