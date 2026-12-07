# 24: Electron Shell

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the Electron folder.

The shell has its own catalog and its own catalog instance. The context-length number on the Translation Setup backlog takes the region's format here if the main process can reach the format rule; if not, report why. Remove that backlog line when it is fixed.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. `shell`; 84 new strings; a review agent compared every catalog sentence with the removed inline text.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. Line 24 on, `electron` off the root ignore list; changed-file lint green (it linted everything, since the config changed).
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. Object prop (`contextMenu.cjs` label), expression (ternary in `contextOverflow.cjs`), handler (`'Choose a folder'` in an `ipcMain.handle` handler in `main.cjs`), plain-module all-caps constant (`modelMove.cjs`): each failed by name, each restored and diffed equal. No JSX in the area. A handler passed to `.on(…)` does not bite; see Guard hole below.
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. Review gates green; `electron/` plus touched suites 552 passed.
- [x] The prompt request test stays green. `GameViewer.uiLanguage.test.tsx`, 3 of 3.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. `src/i18n/README.md`: the shell section (`shellT`, the move table, the engine host, ids as bare strings, the number format), the callee and key exemptions, the callback hole.

For you: in the desktop build, open the app menu, close with unsaved changes, and trigger the context-length message. Each must read as before.

## Landed

**How text reaches the screen, per message**

- 🪟 Dialogs and menus (crash, hang, leave, launcher handoff, spelling menu, folder picker title): `shellT` in the main process, written in the shell's language when the options are built.
- 📨 Every sentence the page shows as it is (thrown IPC errors, the engine state's `error`, the local endpoint's error bodies): **written in the shell's language at that moment** (ruling Q1, Q3). No IPC or HTTP shape changed. An error already in state keeps its language after a switch, as accepted.
- ⚙️ The engine host has its own pinned shell text. Main sends `{ language, formatLocale }` at the fork and at each UI Language change (`llmEngine.setLanguage`, a new host method on the internal protocol only).
- 🔢 The context-length numbers, Context Size and Parallel Requests take the region's format through `electron/formatLocaleRule.cjs` (Q2). English on a US device: `8192` now reads `8,192` in the load-error sentences, the planned change. The context-length backlog line is removed.
- 🔎 Readers that compare text: none. The page shows `engine.error` and the 400 body as they are (`LocalModelStatus`, `AiSetupGate`); the only compare is `DOWNLOAD_PAUSED`, which stays a code.
- 🧾 In the player's language for staff: the context-length 400 message reaches Error Details as the server's message; `cudaError` reaches Error Details as its details (`LocalModelPanel`); a merge error shows in the merge dialog. No bug report field reads these.

**Strings moved:** 84 into `shell.json` (crash and hang prompts, launcher handoff, spelling menu, model folders, downloads, model move, CUDA unpack, engine, load errors, context overflow, profile merge, updates). Default names moved: none.

**Tests edited**

- `llamaServer.test.mjs` (4 rows), `llmEngine.test.mjs` (2 rows): `Context Size 8192` → `8,192` and `4096` → `4,096`, the planned number format.
- `shellLanguage.test.mjs`: the `app` stub gains `getSystemLocale`, which the start now reads.
- `modelDownload.test.mjs`, `cudaInstall.test.mjs`: `busyMessage` and `hostMessage` are functions now, read at the throw; assertions unchanged.
- `site/bundleBoundary.test.ts`: `electron/formatLocaleRule.cjs` joins the allowed shared CommonJS list (no ceiling changed).
- New: `shellText.test.mjs` (region format, every decimal, pinned host text, `shellT`, change listeners), a host-language block in `llmEngineProxy.test.mjs` (English before a language message, the test language after it, on a live child and on the next fork; it fails with the fork send removed), guard rows in `eslint.literal-guard.test.ts`.

**Guard exemptions added**

- Callees: `path.*`, `fs.*`, `crypto.*`, `digest`, `spawn`, `execFile`, `fork`, `setHeader`, `setEncoding`. Keys: `backend`, `phase`, `origin`, `stdin`, `stdio`, `flags`. Each has a test row.
- Paths: `electron/perfMeter.cjs` (DEV_ONLY), `electron/fakeLlamaServer.mjs` (TEST_SUPPORT); line 24 ignores the shell's catalog code (`shellLanguage`, `uiLanguage`, `generatedLanguage`, `formatLocaleRule`).
- About 85 reasoned disables for ids in untyped CommonJS (status and state ids, CLI arguments, routes, scheme and folder names). `status` and `state` stay checked, since an existing row pins a status line as text.

**Guard hole, for ticket 25:** an exempt callee exempts its callbacks too. With `on` and `once` on the callee list, a dialog inside `contents.on('…', () => …)` lints clean (the crash and hang prompts moved by hand). The spec session has the details.

**Copy faults**

| Key | Sentence | Fault |
|---|---|---|
| `shell.engine.serverStopped` | llama-server stopped unexpectedly (exit code {{code}}). | A failed spawn reads `exit code null` |
| `shell.engine.serverRefusedLoad` | llama-server refused the load: {{reply}} | Shows raw JSON |
| `shell.modelFolders.downloadFolderNotFolder` | Download folder isn't a folder: {{dir}} | Reads as a contradiction |
| `shell.modelFolders.chooseFolder` | Choose a folder | Sentence case beside Title Case titles |
| `shell.modelMove.*` | It isn’t a model file; Destination unavailable; Could not be moved | No final period, unlike sibling reasons |
| `shell.updates.noDmg`, `noWindowsPayload`, `githubStatus` | No .dmg asset found for this release; … | No final period; developer words (`asset`, `payload`) |
| `shell.updates.checksumMismatch` | Update checksum mismatch — download discarded. | Fragment with a dash |
| `shell.launcherHandoff.message` | Start Formamorph from the main Formamorph.exe | No final period |
| `shell.profileMerge.windowClosed` | The window closed | No final period |

**Stayed English, with owner (this ticket)**

- Invariants: `Unknown engine method`, `No modelPath provided.`, `The request body is not JSON.`, `…could not be read.`, `Unknown route`, the pin file missing (`enginePin.cjs`), `Not a launcher build`, the update-not-available-on-this-platform throws (every shipped platform has a branch), unknown merge marker and model-folder field, the `net-fetch` scheme.
- Swallowed or developer-only: `apply-template failed`, `tokenize failed`, `The client hung up.`, `listProcesses` errors, the perf meter, the app protocol's `Not found`.
- `{name} is blocked` (`profileMergeSource.cjs`): built in the hidden reader page, which has no catalog, and it names an internal database id.
- llama-server's own log lines and the system's error text inside sentences; the process name `Formamorph Engine` and the dialog title `Formamorph` (brand).

**Edits in files another ticket owns** (allowed by ruling Q2 or needed by it): `src/i18n/formatLocale.ts` (re-exports the rule; API unchanged, its tests unedited), `scripts/sharedCjs.mjs`, `scripts/shipBundledWorlds.mjs` (its loader gains the shared CommonJS plugin, since `formatLocale.ts` now imports a `.cjs`), `site/bundleBoundary.test.ts`, `scripts/testSelection.mjs` (classifies the two new tests that use a temp folder), `docs-internal/backlog.md`.

**Not verified**

- Nothing in a real desktop run: the dialogs, the spelling menu, the folder picker, the context-length message, the engine host reading `shell.json` inside `app.asar` from a utility process, and the language switch reaching a running engine.
- `createPinnedShellText` builds the test languages in packaged builds too. Only main's pick keeps them unreachable.

**For you**

- In the desktop build, open the app menu, close with unsaved changes, and trigger the context-length message. Each must read as before.
- In an unpackaged desktop start, switch the UI Language to the test language, then load a model that does not fit. The engine error should read accented.
