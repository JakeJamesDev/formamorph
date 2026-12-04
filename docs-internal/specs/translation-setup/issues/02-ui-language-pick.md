# 02: UI Language Pick

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It carries a `For you:` line (the Android device check), which the gates cannot cover.

## What to build

The app decides which language to show on each device.

- One pure function picks the UI Language. Inputs: the saved choice, a platform value, the device's language list, and the list of shipped languages.
- Order: saved choice, platform value, device list, English.
- Matching tries the exact tag, then the language without its region, then the next entry in the device list.
- The platform value is an empty slot in this ticket. Steam's game language fills it in a later effort.
- The saved choice is a per-device setting. It has no control in Settings while English is the only language. A dev-only route can set it.
- The UI Language and the AI Language never set each other.
- The root element carries the language and its direction.
- A change of the UI Language applies without a restart, and loads that language's chunks on demand.

This ticket owns the pick function and the saved-choice setting. Tickets 03, 04 and 05 import them.

## Acceptance criteria

- [ ] The pick function returns the saved choice when it is a shipped language, and ignores a saved choice that is not shipped.
- [ ] With no saved choice, a regional tag matches its plain language, and the second device entry is tried before English.
- [ ] With nothing matching, the result is English.
- [ ] A platform value outranks the device list and ranks under the saved choice.
- [ ] With the test-only language set through the dev-only route, the proof string of ticket 01 shows in that language after a reload.
- [ ] The root element's language and direction attributes follow the UI Language, checked with a right-to-left test tag.
- [ ] Settings shows no UI Language control. A DOM read of the settings screens confirms it.
- [ ] A change of the UI Language leaves the stored AI Language unchanged, and the reverse.
- [ ] No world or save export contains the UI Language.
- [ ] The developer guide says how the language is picked and how to set it in development.

For you: on an Android device with a dev build, set the system language to a language other than English, and confirm with the dev-only route's readout that the app reports that language. Then set a per-app language in system settings, if the device offers one, and note what the app reports.
