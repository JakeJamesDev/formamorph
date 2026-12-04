# 01: Catalog And Typed Keys

Status: ready-for-agent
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

- [ ] The proof string renders in English through the normal test render, and in the test-only language after a switch.
- [ ] A removed or misspelled key fails typecheck. Prove it by reinstating the mistake once, and name the error.
- [ ] A missing key in the test-only language shows the English text, never the key.
- [ ] One case shows catalog text read outside a React component, and it follows a language change.
- [ ] The test-only language is absent from the production build output. Name how you checked.
- [ ] An edit to one catalog file does not select every test file. Show the affected-test selector's output for a catalog edit, with the count.
- [ ] Test time for a fixed batch of files is measured before and after the setup change, in one session, and both numbers are in the ticket.
- [ ] The developer guide exists and covers a string, a value and a plural.
- [ ] The changelog fragment names the new catalog under the technical bucket.
