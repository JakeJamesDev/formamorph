# 06: Client Reports UI Language

Status: ready-for-agent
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

- [ ] Tests with the network stubbed: a report at sign-in, a report on a language change, none while signed out.
- [ ] A failed report shows no error and does not block the change.
- [ ] Each test fails when its behavior is reverted.
