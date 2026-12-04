# 01: Catalog And Typed Keys

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes the shared test setup and must keep test selection narrow (the spec's "a catalog edit must not select every test file"). A miss there passes the gates and costs every later gate run.

## What to build

The game app can show text from a catalog. English is the one catalog, and one proof string goes through it.

- Add i18next and its React binding at their current versions. Confirm each package's identity and version from the registry first.
- Create the English catalog with the spec's namespaces: shared components, game, account site, landing page, Electron shell, and server error codes. Empty namespaces are fine.
- English loads at startup in the main bundle. Any other language loads on demand, one chunk per language and namespace.
- Keys are typed through the selector API. Confirm first that it works on the project's TypeScript version; if it does not, stop and ask the spec session.
- Text outside React reaches the catalog through the shared instance. Show this with one case.
- The shared test setup starts the instance with the real English catalog. Existing tests stay unchanged.
- Add a test-only second language. It never ships in a build.
- Move one low-risk string of the game app to the catalog as the proof string.
- Write a short developer guide: how to add a string, name a key, pass a value, and write a plural. Later tickets extend it.

This ticket owns the catalog location, the namespace names, the shared instance and the test-only language. Later tickets import them.

## Acceptance criteria

- [x] The proof string renders in English through the normal test render, and in the test-only language after a switch. `LibraryGroupPicker.test.tsx` "asks for a group name in English, then in the picked language"; it went red with the string hardcoded again.
- [x] A removed or misspelled key fails typecheck. Prove it by reinstating the mistake once, and name the error. `$.game.library.enterGroupNam` in `LibraryGroupPicker.tsx`: `npm run typecheck` exit 2, `error TS2551: Property 'enterGroupNam' does not exist on type 'FilterKeysObject<{ enterGroupName: string; groupNameTaken: string; }, undefined>'. Did you mean 'enterGroupName'?`
- [x] A missing key in the test-only language shows the English text, never the key. `src/i18n/instance.test.ts` "shows the English text for a key the language lacks, never the key"; with the fallback off it read `library.groupNameTaken`.
- [x] One case shows catalog text read outside a React component, and it follows a language change. `groupNameTakenMessage()` in `src/lib/libraryOrganization/operations.ts` (was a constant); `instance.test.ts` "gives a plain module the text of the current language". Both components that show it re-render on a switch (`LibraryGroupPicker.test.tsx`, `LibraryTileGrid.filter.test.tsx` "names a taken folder name in the picked language", red before `FolderHeader` subscribed).
- [x] The test-only language is absent from the production build output. Name how you checked. `vite build` into a scratch folder, then a search of every output file: the `qaa` text, the `qaa` tag in JS and the `test/locales` path each match 0 files. The English proof string is in the main `index-*.js` chunk.
- [x] An edit to one catalog file does not select every test file. Show the affected-test selector's output for a catalog edit, with the count. With `library.enterGroupName` edited in `en/game.json`, `node scripts/affectedTests.mjs HEAD --plan` lists **68 of 2,311** test files: the 23 always-run files plus the files that import the group picker (App shells, MainMenu views, `LibraryGroupFlow`, `LibraryGroupPicker`, `LibraryTileGrid.*`). `src/i18n/instance.test.ts`, which reads only the other key, is not listed. `scripts/testSelection.test.mjs` covers a changed key, a plural form, a new unnamed key, and a deleted or broken file (whole namespace, with the reason on stderr).
- [x] Test time for a fixed batch of files is measured before and after the setup change, in one session, and both numbers are in the ticket. Batch: `src/components/ui/` + `src/lib/tts/`, 34 files, 703 tests, vitest's `Duration`. Before (no i18n start): 14.74, 9.51, 15.38, 17.50 s. After: 7.81, 8.21, 16.71, 8.94, 9.52 s. Other sessions' load moves each run by up to 2×; setup is 6–8% of the run in both, so no cost shows.
- [x] The developer guide exists and covers a string, a value and a plural. [`src/i18n/README.md`](../../../../src/i18n/README.md); its value and plural examples ran under node with strict selectors ("By Ada", "1 world | 3 worlds").
- [x] The changelog fragment names the new catalog under the technical bucket. `docs-internal/changelog.d/translation-setup-01.md`, `Minor / Added / 🛠️`.

## Landed

**Not verified:** none.

**For you:**
- Library tab → a tile's menu → Create New Group… → submit with an empty name: "Enter a group name." shows as before.
- Open a folder and rename it to another folder's name: "A group already has this name." shows as before.

**Notes for later tickets:**
- The selector mode is `strict`: every key starts with its namespace (`$.game.library.enterGroupName`). Measured on 15,000 keys and 1,001 calls: `true` 1.81 s, `optimize` 1.51 s, `strict` 1.98 s. `optimize` needs the full plural key, which breaks plural lookup.
- A worker has no started instance. The guide says to pass text in from the page.
- `npm run gen-notices` fails on the bundled-world check unless `NODE_ENV=production` is set; this ticket ran it that way.
