# 04: Account Site Catalog

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: A clear-scope slice with an in-repo example (ticket 01's app setup) and an existing guard, the site bundle boundary test, that checks the main risk.

## What to build

The account site shows text from the catalog and follows the same UI Language as the app.

- The site starts the shared instance with the shared, site and server-error namespaces only.
- The site uses ticket 02's pick function and saved choice. On formamorph.ai the site and the web app share one origin, so they share the choice.
- The site's root element carries the language and its direction.
- Move one low-risk site string to the catalog as the proof string.
- The game namespace stays out of the site bundle.

This ticket owns the site's instance setup. Tickets 07 and 10 build on it.

**From ticket 02's landing.** The site imports the pick through `src/i18n/uiLanguage.ts`, which loads the one CommonJS source file under `electron/`. The site's own Vite config needs the same dev wrapper for that file as the app's config has, and the bundle boundary list must allow it.

## Acceptance criteria

- [x] The pick runs on the site in its dev server and in its production build. Name how you checked each. *Dev: `vite --config vite.site.config.js`, `/nope` with no saved choice gave `lang=en dir=ltr` and "Page Not Found"; saved `qaa` gave `lang=qaa` and the `qaa` title (DOM reads). Without the shared CJS wrapper the dev page threw "does not provide an export named 'pickUiLanguage'". Prod: `npm run build:site`, then `vite preview --base /site-app/`; `/site-app/nope` gave `dir=ltr`, which the built `index.html` lacks, so the pick ran; a saved `qaa` stayed stored and the page stayed English, since production ships English only.*

- [x] The site's proof string renders in English, and in the test-only language when the saved choice names it. *`site/pages/NotFoundPage.test.tsx` (English, then `qaa` after a switch); `site/sharedUiLanguage.test.tsx` reads `qaa` from the saved choice through the site start.*
- [x] The site bundle boundary test fails when a site module loads the game namespace. Prove it by reinstating the import once. *Adding `import './locales/en/game.json'` to `src/i18n/site.ts` failed "reaches no game, landing or shell catalog…" with the route `site/main.tsx → @/i18n/site → ./locales/en/game.json`; widening its test glob to `*` failed it on `qaa/game.json` and `qaa/shell.json`.*
- [x] The built site output holds no game-namespace text. Name how you checked. *A Node script read every file in `site-dist/` and searched for each string in `locales/en/game.json` and `testLocales/qaa/game.json`: all absent. The control string "Page Not Found" from `site.json` was found.*
- [x] A saved choice written by the app is read by the site on the same origin, shown by a test that writes it one way and reads it the other. *`site/sharedUiLanguage.test.tsx`: the app's start writes `qaa` and a fresh site start reads and renders it; the reverse writes from the site's module graph and a fresh app start reads it. Both load the real `@/i18n/app` and `@/i18n/site` after `vi.resetModules()`.*
- [x] Existing site tests pass unchanged. *No existing site test edited; the `site/` tests ran in the gates' affected set and in the prepare gates.*
- [x] The developer guide says which namespaces the site may load. *`src/i18n/README.md`, "The account site loads three namespaces".*

## Landed

**Not verified**

- None.

**For you**

- The dev CJS wrapper moved from `vite.config.js` to `scripts/sharedCjs.mjs`, which both Vite configs import. Tickets 03 and 11, check your own `vite.config.js` edits after a rebase.
- The boundary test gained a second walk that follows relative imports and catalog globs. It also allows `electron/engineDevice.cjs`, which the lazy community route already reached through the settings context.
- `site/header.tsx`, the landing header entry, has no catalog start yet. Ticket 10 owns its language.
- The proof test uses plain `render`: the site has no shared render helper.
