# 02: Namespaces And Test Language

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes the shared test setup and the catalog loading that every screen uses, and the test gate selects tests by catalog key.

## What to build

The catalog structure that 20 parallel tickets write into.

- **Namespaces.** The game app's text splits into namespaces by screen group, so that a group's text loads with its code. Set the groups and names from how the app splits its code today. Each area ticket of this spec (05 to 22) must be able to tell its namespace from the guide.
- App start loads only what the first screen needs. The pilot's keys move to their group's namespace.
- The account site keeps its three-namespace rule. The shell keeps its own catalog.
- **The test language is generated.** Tests and dev builds build it in memory from the English catalog. The hand-written test-language files go away. The dev route for the UI Language still shows it.
- **One catalog test per surface** builds the test language and proves that every key resolves and every plural key has its forms.
- **The prompt guard (Q7).** A test pins that the AI request bodies are byte-equal under English and under the test language. Use the byte-equal request body tests as prior art.
- The test gate's selection by changed catalog key works for each new namespace.

## Acceptance criteria

- [x] The guide's namespace table names each group, what it holds, and when it loads. `src/i18n/README.md`: namespace table with a Loads column, the area-to-namespace table (Q1), and the gate table.
- [x] A screen group's namespace is not in the first-screen bundle. Show the bundle evidence. `vite build`: `play`, `editor`, `settings` and `help` are their own chunks (`assets/play-*.js` and so on), reached from `index-*.js` only through `import()` (`"./locales/en/editor.json":()=>…import('./editor-….js')`). The main bundle imports only `shared`, `game` and `errors`.
- [x] The pilot's dialog reads the same English from its new namespace; its mounted tests pass unedited. By ruling Q1 the pilot's keys stay in `game`, which loads at start. `LoadGameDialog` and `SaveList` tests pass with no edit.
- [x] No ticket of this effort needs a hand-written test-language file; the dev route shows the Load Game dialog in the generated language (amended by ruling Q3). `qps` is built in memory by `electron/generatedLanguage.cjs`. DOM read of `#dev?view=mainMenu&modal=menu&uiLanguage=qps`: the dialog reads `Ļöáð Ĝáḿé`, `Íḿþöŕţ`, `Ɓáçķ`; the readout shows `shipped en, qaa, qps`.
- [x] The catalog test fails when a key is removed from use, and when a plural key lacks a form. Prove each by a mutation, then restore. `src/i18n/catalog.test.ts`: removing `loadGame.back` from English failed the resolve check; pointing both readers of `loadGame.dragToReorder` at another key failed the unread-key check; removing `folderSaves_other` failed the plural check. Each file restored.
- [x] The prompt test fails when a prompt string is made to read the catalog. Prove it by a mutation, then restore. `src/views/GameViewer.uiLanguage.test.tsx`: `markdownGuidance` appending `i18n.t($.game.loadGame.title)` failed all three thinking modes; restored.
- [x] A catalog edit in a new namespace selects the tests of the code that reads the key. `scripts/testSelection.test.mjs` runs one git-repo case per screen group; making `catalogFile` reject `editor` failed the `editor` case.
- [x] The site's bundle boundary test still passes. `site/bundleBoundary.test.ts` green; the generator is added to its allowed shared CJS.

## Landed

**Not verified**

- Nothing left unticked.

**Report**

- Strings moved: none; the four screen-group catalogs start empty.
- Tests edited, with reason:
  - `scripts/catalog/catalogTools.test.ts`: one import line. It now reads `HAND_WRITTEN_TEST_LANGUAGE` (`qaa`), because `TEST_LANGUAGE` is now `qps` and this test needs the qaa files (Q3). No assertion changed.
  - `site/bundleBoundary.test.ts`: `electron/generatedLanguage.cjs` joins the allowed shared CJS, and the site-start check names the two catalog-start CJS files.
  - `electron/shellLanguage.test.mjs`, `scripts/testSelection.test.mjs`: new cases only.
- Collisions between `qaa` and `qps` (Q3):
  - Shared constant: `src/test/testLanguage.ts` now has `TEST_LANGUAGE = 'qps'` and `HAND_WRITTEN_TEST_LANGUAGE = 'qaa'`.
  - Dev loaders: dev builds of the app, the site and the unpackaged shell list both languages.
  - `nonUiCatalogFiles.mjs` is unchanged. The app's glob now lists its own namespaces by name, so it emits no `site`, `landing` or `shell` chunks.
  - `site/headerLanguage.test.tsx` switches to `qps` and asserts text that equals the qaa file's text. It passes because the generator matches the hand-written style letter for letter.
- Left as is:
  - `landing/testHelpers.ts` keeps its own `[qps]`-prefix marker for the landing tests. The landing page is out of this spec's scope.
  - The generator (about 1 KB) ships in the production bundle, inert: production never lists `qps`. Removing it needs a dynamic import in the start file.
  - The prompt guard switches the language before the game view mounts, so reads at mount and at request time are covered. A prompt read at module load stays English in both arms and is not caught.
  - A screen-group chunk that fails to load opens its gate with raw keys until reload; i18next does not retry. The guide says so.
- Guard exemptions added: none. Copy faults found: none.

**For you**

- Open the World Editor, Settings and the game view on a slow connection (DevTools throttling) and see that each opens without a flash of raw keys.
