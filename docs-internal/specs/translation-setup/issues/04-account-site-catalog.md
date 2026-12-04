# 04: Account Site Catalog

Status: ready-for-agent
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

- [ ] The pick runs on the site in its dev server and in its production build. Name how you checked each.

- [ ] The site's proof string renders in English, and in the test-only language when the saved choice names it.
- [ ] The site bundle boundary test fails when a site module loads the game namespace. Prove it by reinstating the import once.
- [ ] The built site output holds no game-namespace text. Name how you checked.
- [ ] A saved choice written by the app is read by the site on the same origin, shown by a test that writes it one way and reads it the other.
- [ ] Existing site tests pass unchanged.
- [ ] The developer guide says which namespaces the site may load.
