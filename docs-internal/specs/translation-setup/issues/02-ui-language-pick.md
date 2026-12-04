# 02: UI Language Pick

Status: ready-for-human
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

- [x] The pick function returns the saved choice when it is a shipped language, and ignores a saved choice that is not shipped. Unit tests `returns a saved choice that is shipped…` and `ignores a saved choice that is not shipped` in `src/i18n/uiLanguage.test.tsx`; mutation-checked.
- [x] With no saved choice, a regional tag matches its plain language, and the second device entry is tried before English. Unit tests `matches a regional device tag…` and `tries the second device entry before English`; each went red with its rule removed.
- [x] With nothing matching, the result is English. Unit test `falls back to English when nothing matches`.
- [x] A platform value outranks the device list and ranks under the saved choice. Unit test `ranks the platform value…`; went red with the platform moved after the device list.
- [x] With the test-only language set through the dev-only route, the proof string of ticket 01 shows in that language after a reload. Dev server: `#dev?uiLanguage=qaa`, then a reload on `#dev?probe=uiLanguage`; the shared instance returned `Ëñţéŕ á ĝŕöûþ ñáḿé.` for `library.enterGroupName`, and the readout showed `qaa` (frame `.scratch/translation-setup-02/frames/ui-language-readout.png`). Unit test `starts in the saved choice, as a reload does`. The field error itself was not rendered: its form disables submit on an empty name.
- [x] The root element's language and direction attributes follow the UI Language, checked with a right-to-left test tag. Unit tests `sets the root lang and dir` (`ar` gives `rtl`), the `getTextInfo`-absent fallback test, and `uiLanguageOverlap.test.ts` (the last change owns the root). Live: `lang="qaa" dir="ltr"` on the dev server; the production build sets `dir="ltr"`.
- [x] Settings shows no UI Language control. A DOM read of the settings screens confirms it. DOM read of the Settings dialog, all six tabs in Simple and Advanced, on the dev server: the only language control is the existing AI Language field.
- [x] A change of the UI Language leaves the stored AI Language unchanged, and the reverse. Unit test `a UI Language change leaves the AI Language as stored, and the reverse` reads both stored values.
- [x] No world or save export contains the UI Language. Source read: only `src/i18n/uiLanguage.ts` touches `FORMAMORPH_uiLanguage`. World files, saves and backups come from world, save and IndexedDB records; backup categories are worlds, saves, entities and dictionaries.
- [x] The developer guide says how the language is picked and how to set it in development. `src/i18n/README.md`, sections "Which language shows" and "Set it in development".

For you: on an Android device with a dev build, set the system language to a language other than English, and confirm with the dev-only route's readout that the app reports that language. Then set a per-app language in system settings, if the device offers one, and note what the app reports.

## Landed

**Not verified**

- The Android check (the For-you line): no device here. The live-reload steps below are untested on a device. The `npx cap run android -l …` command parsed in PowerShell and reported no device.

**Runs in four places** (spec-session condition on Q1). `electron/uiLanguage.cjs` ran in the Vite dev server (wrapped through `SHARED_CJS` in `vite.config.js`), in vitest, in a production `vite build` served statically (the pick set `dir`, ignored an unshipped saved `qaa`, showed no readout), and in the Electron main process (an `npx electron` script: `process.type` was `browser`, and `app.getPreferredSystemLanguages()` fed the pick). The production output holds no `qaa` tag, catalog text or `testLocales` path.

**Moved: the test-only catalog** is now `src/i18n/testLocales/qaa/` (spec-session ruling A), because the dev bundle reads it and the build-skip guard in `scripts/buildDecision.test.mjs` must see it. `src/test/i18nSetup.ts`, `scripts/testSelection.mjs` (`CATALOG_DIRS`) and the guide follow.

**For ticket 04.** The site imports `@/i18n/uiLanguage` (`src/i18n/uiLanguage.ts`), which imports `electron/uiLanguage.cjs`. The site's own Vite config needs the same `SHARED_CJS` dev wrapper, and the bundle boundary list must allow that file.

**For later (intent).** Matching drops a script subtag, so `zh-Hant-TW` falls back to `zh`, never `zh-Hant`. Rule on it before a Chinese catalog ships.

**For you**

- For you: on an Android device with a dev build, set the system language to a language other than English, and confirm with the dev-only route's readout that the app reports that language. Then set a per-app language in system settings, if the device offers one, and note what the app reports.
- How (untested on a device). `npm run android:run` makes a production bundle with no readout, so use Capacitor's live reload against your `user` dev server on port 5179:
  1. Start the `user` dev server as you normally do. The app shows at `http://localhost:5179`.
  2. Connect the device with USB debugging on. If `dist` does not exist yet, run `npm run android:sync` once.
  3. Run `npx cap run android -l --host localhost --port 5179 --forwardPorts 5179:5179`. The app opens on the device and loads from your dev server.
  4. On the PC, open `chrome://inspect`, inspect the app's WebView, and run `location.hash = '#dev?probe=uiLanguage'` in its console. A green readout shows at the top left of the device screen.
  5. Read the **device list** row: it shows the system language, such as `de-DE`. **picked** stays `en`, because English is the only shipped language. Report both rows.
  6. Set a per-app language for Formamorph in system settings, if offered, reopen the app, repeat step 4, and report the **device list** row again.
  - The run writes a server URL only into `android/app/src/main/assets/capacitor.config.json`, which is gitignored, so no tracked file changes. To return to the normal build, run `npm run android:run`: its sync rewrites that file without the URL.
