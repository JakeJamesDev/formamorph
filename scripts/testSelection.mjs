// Which tests a ticket's change can affect, beyond what vitest's import walk sees (scripts/affectedTests.mjs).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { NON_UI_CATALOG_FILES } from '../src/i18n/nonUiCatalogFiles.mjs';

/** Above this many characters of paths, a gate runs on everything: Windows caps a command line at 32,767. */
export const MAX_ARGS_LENGTH = 30000;

/** Whether these paths fit on one command line. */
export const fitsCommandLine = (paths) => paths.join(' ').length <= MAX_ARGS_LENGTH;

/** Room for git's output on a large tree. */
const GIT_BUFFER = 64 * 1024 * 1024;

/** A git command's NUL-separated file list. */
export const gitFiles = (command, ...args) =>
  execFileSync('git', [command, '-z', ...args], { encoding: 'utf8', maxBuffer: GIT_BUFFER }).split('\0').filter(Boolean);

/** The paths in a `@<path>` change source: a file of newline-separated repo paths, in place of a git base. */
const listedFiles = (source) => readFileSync(source.slice(1), 'utf8').split('\n').map((line) => line.trim()).filter(Boolean);

/**
 * The files changed in the working tree since `base`, new files included, deleted files left out. The working tree
 * counts so the gates see uncommitted edits; in prepare the tree is clean, so this equals `base...HEAD`.
 */
export const changedSince = (base) => (base.startsWith('@') ? listedFiles(base).filter((file) => existsSync(file)) : [
  ...gitFiles('diff', '--name-only', '--diff-filter=d', base),
  ...gitFiles('ls-files', '--others', '--exclude-standard'),
]);

/** `changedSince` with deleted files kept, a renamed file's old path among them. */
export const touchedSince = (base) => (base.startsWith('@') ? listedFiles(base) : [
  ...gitFiles('diff', '--name-only', '--no-renames', base),
  ...gitFiles('ls-files', '--others', '--exclude-standard'),
]);

/**
 * Tests whose result depends on files they don't import. The ticket test gate runs them every time. A scan of one file
 * at a time for a form to forbid belongs in ESLint; what stays here reads docs, CSS or worlds, needs many files at once, or pins what a file must say.
 */
export const ALWAYS_RUN = {
  'eslint/eslint.literal-guard.test.ts': 'scans every source file so no file belongs to two guard lines, and lints its typed fixture by path',
  'eslint/eslint.regexp.test.ts': 'checks that each Test Bench regex helper the lint config names still exists',
  'scripts/buildDecision.test.mjs': 'scans every tracked source file and glob import to keep the build skip set honest',
  'scripts/changelogFormat.test.mjs': 'reads docs/Changelog.md and runs scripts/extractReleaseNotes.mjs as a child process',
  'scripts/noPersonalPaths.test.mjs': 'scans every tracked text file for personal details',
  'scripts/recentChangesSlice.test.mjs': 'reads docs/Changelog.md',
  'scripts/testSelection.test.mjs': 'scans every test and source file to keep these lists complete',
  'site/bundleBoundary.test.ts': 'scans the site and app sources for imports',
  'site/supporterTokens.test.ts': 'reads the app and site stylesheets',
  'src/components/ChangelogUi.test.tsx': 'reads src/index.css',
  'src/i18n/catalog.test.ts': 'scans every source that can read a catalog key, and the English catalogs',
  'src/lib/aiRequest/localEngineImageDrop.test.ts': 'reads electron/llmEngine.cjs',
  'src/lib/bundledFingerprint.test.ts': 'scans src/defaultworlds and reads the shipped avatars',
  'src/lib/codeHighlight.test.ts': 'reads src/index.css',
  'src/lib/coref/contributionNames.test.tsx': 'pins the names src/views/GameViewer.tsx hands a contribution',
  'src/lib/coref/speakerPalette.test.ts': 'reads src/index.css',
  'src/lib/formaquestion/helpPackBoundary.test.ts': 'scans the app sources for an import of the help pack',
  'src/lib/helpTopics.test.ts': 'checks that each help topic page exists in docs/',
  'src/lib/logoGradient.test.ts': 'reads src/index.css',
  'src/lib/personaReaders.test.ts': 'pins the lists GameViewer.tsx, newGameActions.ts, GamePanels.tsx and liveScene.ts hand each reader',
  'src/lib/supporterTokens.test.ts': 'reads src/index.css',
  'src/lib/surface/surfaceReportChecks.test.ts': 'scans every src file for surface reports',
  'src/lib/useResolvedWorld.playerName.test.tsx': 'pins how src/views/GameViewer.tsx and src/lib/gameActions/newGameActions.ts call resolveOpening',
  'src/lib/viewportSizing.test.ts': 'reads view sources and src/index.css',
  'src/lib/worldSearchLabels.test.ts': 'scans src/managers sources',
  'src/managers/editorHelpCap.test.ts': 'scans the World Editor sources for help lines',
  'src/test/tokenCorpus.ts': 'scans every src file and bundled world for prompt tokens; selects promptTokenGrammar.test.ts',
  'src/test/corefGold.ts': 'reads the private coref gold sets beside the checkout, which no change here alters',
};

/** Tests whose sources no reach rule sees. A narrowed rerun (scripts/narrowedRerun.mjs) runs them whenever they are selected. */
export const NEVER_SKIP = {
  'src/lib/entityMatch.workerBundle.test.ts': 'bundles src/lib/entityMatch.ts from a path',
  'src/lib/workerBundles.test.ts': 'bundles the worker entries from their paths',
  'src/lib/testBench/benchWorker.language.test.ts': 'bundles src/lib/testBench/benchWorker.ts from a path',
};

/** Tests, and modules that tests import, that read from disk, but only what the module graph already covers. */
export const GRAPH_COVERED = {
  'scripts/catalog/catalogTools.mjs': 'reads the catalogs, whose path triggers name its tests; a change to it runs the full suite',
  'scripts/catalog/languageSummaryPlugin.mjs': 'reads the catalogs, whose path trigger names its test; a change to it runs the full suite',
  'scripts/lib/demoGame.mjs': 'reads package.json, which reruns everything, and worlds and scenes, whose path triggers name its test',
  'scripts/catalog/keyTests.mjs': 'tests call only keySelections, which reads nothing',
  'electron/modelDownload.test.mjs': 'reads only its own temp folder',
  'src/lib/surface/surfaceLabels.test.ts': 'reads only surfaceLabels.ts, which it also imports',
  'electron/modelMove.test.mjs': 'reads only its own temp folder',
  'electron/modelScan.test.mjs': 'reads only its own temp folder',
  'electron/profileMerge.test.mjs': 'reads only its own temp folder',
  'electron/profileMergeModelFolder.test.mjs': 'reads only its own temp folder',
  'electron/profileMergeModels.test.mjs': 'reads only its own temp folder',
  'electron/samePath.test.mjs': 'reads only its own temp folder',
  'scripts/slowTestReporter.test.mjs': 'reads only its own temp folder',
  'scripts/steamScan.mjs': 'reads only the folder its caller passes and its own rule files',
  'scripts/steamScan.test.mjs': 'reads only its own temp folder',
  'scripts/stripSeededWorlds.test.ts': 'reads only its own temp folder',
  'scripts/slowTestHistory.test.mjs': 'reads only its own temp folder',
  'scripts/slowTestHistory.mjs': 'reads the timing history in the git folder, which no source change alters',
  'scripts/slowTestReporter.mjs': 'reads the timing history and git history, which no source change alters',
  'scripts/versionSiteImages.test.mjs': 'reads only its own temp folder',
  'electron/shellLanguage.cjs': 'reads the shell catalogs, which a path trigger covers, and the saved copy in the folder its caller passes',
  'electron/portableProfile.cjs': 'reads only the paths its caller passes',
  'electron/winUpdate.cjs': 'reads only the profile folder its Electron app names',
  'electron/shellLanguage.test.mjs': 'reads its own temp folder and electron/main.cjs, which a path trigger covers',
  'electron/shellLanguage.bridge.test.mjs': 'reads its own temp folder and electron/preload.cjs, which a path trigger covers',
  'electron/leavePrompt.test.mjs': 'reads only its own temp folder',
  'electron/shellText.test.mjs': 'reads only its own temp folder',
  'electron/llmEngineProxy.test.mjs': 'reads only its own temp folder; its engine child reads the shell catalogs through electron/shellLanguage.cjs',
  'scripts/moveReach.test.mjs':'reads its own temp folder and walks src/lib/uuid.ts, whose closure it never asserts',
  'testing/baseline/harness/planning-parser-probe.test.ts': 'reads files only under PARSER_PROBE=1',
  'testing/baseline/harness/planning/sample.ts': 'writes only the file its caller passes',
  'testing/baseline/harness/planning/sample.test.ts': 'reads only its own temp folder',
  'testing/baseline/harness/planning/run.ts': 'reads and writes only the run folder its caller passes',
  'testing/baseline/harness/planning/armRun.ts': 'writes only into the run folder its caller passes',
  'testing/baseline/harness/planning/run.test.ts': 'reads only its own temp folder',
  'testing/baseline/harness/runRecord.mjs': 'writes only the run folder its caller passes, and reads the git commit, which no source change alters',
  'testing/baseline/viewer/runStore.mjs': 'reads only the runs folder its caller passes',
  'testing/baseline/viewer/exportRun.mjs': 'reads only its own viewer sources and the runs folder its caller passes',
  'testing/baseline/viewer/runLoader.test.ts': 'reads only its own temp folder',
  'testing/coref/manifest.test.ts': 'reads only its own temp folder',
  'testing/coref/manifest.mjs': 'reads only the paths its caller passes',
  'testing/coref/seedEditorServer.test.ts': 'reads only its own temp folder',
  'testing/coref/seed-editor-server.mjs': 'reads its own page files and the data files under the root its caller passes',
  'src/test/bundledRevisions.ts': 'reads the worlds from fixed commits, which no change alters',
  'src/test/saveFixtures/stored.ts': 'writes its fixtures only under CAPTURE_SAVE_FIXTURES=1, and reads them through an import glob',
  'src/test/newGameStart/recording.ts': 'writes its recordings only under CAPTURE_NEW_GAME=1, and reads them through an import glob',
  'src/test/typeClosure.test.ts': 'reads only its own temp folder',
  'electron/modelDownload.cjs': 'reads only the paths its caller passes',
  'electron/modelMove.cjs': 'reads only the paths its caller passes',
  'electron/modelScan.cjs': 'reads only the paths its caller passes',
  'electron/samePath.cjs': 'reads only the paths its caller passes',
  'electron/llmEngine.cjs': 'writes and reads only its work folder under the root its caller passes',
  'electron/llamaServer.cjs': 'checks only for the bundled binary, which tests replace',
  'electron/llmEngine.test.mjs': 'reads only its own temp folder',
  'electron/llamaServer.test.mjs': 'reads only its own temp folder',
  'electron/nvidiaFacts.cjs': 'runs nvidia-smi only in its default runner, which tests replace',
  'electron/cudaInstall.cjs': 'reads only the engines folder its caller passes; runs tar only in its default extractor, which tests replace',
  'electron/backupFiles.test.mjs': 'reads only its own temp folder',
  'electron/cudaInstall.test.mjs': 'reads only its own temp folder',
  'scripts/versionSiteImages.mjs': 'reads only the folder its caller passes',
  'scripts/copySweep.mjs': 'reads files only in its command-line sweep, which no test calls',
  'scripts/moveReach.mjs': 'reads only the probe file its caller passes; the compiler walks the files the probe names',
  'scripts/testSelection.mjs': 'runs git and reads the tree only in the helpers the gate scripts call',
  'scripts/narrowedRerun.mjs': 'reads the record and the untracked inputs, and runs git, only in helpers the gate scripts call; a test runs them in its own temp repo',
  'scripts/narrowedRerun.test.mjs': 'reads only its own temp folders',
  'scripts/affectedTests.test.mjs': 'reads only its own temp folder',
  'scripts/runTests.mjs': 'reads only its own temp reports and runs vitest and git in the folder its caller passes',
  'scripts/runTests.test.mjs': 'reads only its own temp folder',
  'scripts/gateNote.test.mjs': 'reads only its own temp folders',
  'scripts/gateNote.mjs': 'writes only the note file its runner names',
  'scripts/runOutcomeReporter.mjs': 'writes only the file its runner names; a test of it runs real vitest',
  'scripts/selectionReplay.mjs': 'reads its clone and its results; a test runs it on its own temp repo',
  'scripts/selectionReplay.test.mjs': 'reads only its own temp folders',
  'scripts/selectedTestsReporter.mjs': 'writes only the file its command names; a test of it runs real vitest',
  'scripts/testLedger.mjs': 'reads the tree and its raw output in its command-line run; a test reads only its own temp ledger',
  'scripts/testLedger.test.mjs': 'reads only its own temp folders',
  'scripts/testLedgerHistory.mjs': 'reads gh and transcripts only in gatherHistory, which no test calls; a test runs gatherFixes on its own temp repo',
  'scripts/testLedgerReporter.mjs': 'writes only the file its command names; a test of it uses given modules',
  'scripts/fetchPinnedCommits.mjs': 'runs git only in its command-line run, which no test calls',
  'vite.config.js': 'a change to it runs the full suite',
  'scripts/shipBundledWorlds.mjs': 'reads only the world file its caller names; a change to it runs the full suite',
  'scripts/stripSeededWorlds.mjs': 'reads only the world file an import names; a change to it runs the full suite',
  'scripts/shipNotices.mjs': 'reads the notices file its caller names and the package.json of each module; a change to it runs the full suite',
  'scripts/bundledAvatarCheck.mjs': 'checks only the output folder its build names; a change to it runs the full suite',
  'scripts/espeakCheck.mjs': 'checks only the output folder its build names; a change to it runs the full suite',  'scripts/corefDevManifest.mjs': 'reads files only in the dev server, which no test runs; a change to it runs the full suite',
  'scripts/remoteOrtRuntime.mjs': 'reads only the onnxruntime-web package.json; a change to it runs the full suite',
  'scripts/stashSourceMaps.mjs': 'moves only the maps under the folders its caller names; a change to it runs the full suite',
  'scripts/stashSourceMaps.test.mjs': 'reads only its own temp folder',
  'scripts/keptProtectionSandboxes.mjs': 'reads only the sandbox and cache folders its caller names',
  'scripts/keptProtectionSandboxes.test.mjs': 'reads only its own temp folders',
  'scripts/pruneViteCaches.mjs': 'reads only the cache folder its caller names; a change to it runs the full suite',
  'scripts/pruneViteCaches.test.mjs': 'reads only its own temp folders',
  'scripts/buildWiki.mjs': 'reads only the folders its caller names',
  'scripts/buildWiki.test.mjs': 'reads its own temp folder and docs/, which a path trigger covers',
  'scripts/mapStack.mjs': 'reads only the maps folder and stack file its caller names',
  'scripts/mapStack.test.mjs': 'reads only its own temp folder',
  'scripts/noticesList.mjs': 'reads only the folders its caller names',
  'scripts/validateReleaseSummary.mjs': 'reads files only in its command-line run; its test runs it on the paths the triggers list',
  'scripts/noticesList.test.ts': 'reads only its own temp folders',
  'scripts/bundledWorldHashes.mjs': 'reads only the world file an import names; a change to it runs the full suite',
  'scripts/stripWorldImages.mjs': 'reads files only in its command-line run, which no test calls; a change to it runs the full suite',
  'src/lib/shippedWorld.ts': 'reads its own import graph and its cache in node_modules/.cache',
  'scripts/bundledRevisions.ts': 'reads src/defaultworlds and its git history, which change only with a world file; the world trigger runs its test',
  'landing/testHelpers.ts': 'reads only the hosting scripts a landing page names; the hosting triggers run its test',
};

/**
 * A changed path that matches a glob adds its files to `vitest related`. Each entry covers a `?query` import, a
 * fixture read by path, or a forked process, which vitest's import walk never follows. A source file listed here
 * selects its importers.
 */
export const PATH_TRIGGERS = {
  'scripts/mutationCheck.mjs': ['scripts/mutationCheck.test.mjs'],
  'scripts/mutationCheckPlugin.mjs': ['scripts/mutationCheck.test.mjs'],
  'docs/*.md': ['src/lib/docs/bundledDocsIndex.ts', 'src/lib/docs/docsCoverage.test.ts', 'src/lib/docs/bundledDocsIndex.test.ts', 'src/lib/codeGuideLinks.test.ts', 'scripts/buildWiki.test.mjs'],
  'src/index.css': ['src/lib/landingPulse.test.ts', 'electron/windowChrome.test.mjs'],
  'src/fonts.ts': ['src/fonts.test.ts'],
  'THIRD-PARTY-NOTICES.md': ['src/lib/itemIcons.test.ts', 'scripts/shipNotices.test.ts', 'src/lib/noticesFormat.test.ts', 'src/components/modals/LicensesPanel.test.tsx'],
  'index.html': ['src/components/themeBootstrap.test.ts'],
  // The counter's contract test reads the fixture shared with FormamorphServer as raw bytes, to check its hash.
  'src/test/fixtures/hostedWindowFit.json': ['src/lib/hostedAi/hostedPromptCount.test.ts'],
  // The new-game recordings are read through an import glob in the recorder.
  'src/test/newGameStart/expected/*.json': ['src/test/newGameStart/recording.ts'],
  // The turn save parity test reads its record by path, since a re-record writes it.
  'src/views/GameViewer.turnSaveParity.record.json': ['src/views/GameViewer.turnSaveParity.test.tsx'],
  // The generator reads its template and each language's landing and site catalogs by path, and the page's tests its scripts.
  'landing/template.html': ['landing/generate.mjs', 'landing/generate.test.ts', 'landing/pageScripts.test.ts', 'site/headerLanguage.test.tsx'],
  'src/i18n/locales/*/{landing,site}.json': ['landing/generate.mjs', 'landing/generate.test.ts', 'landing/pageScripts.test.ts', 'site/headerLanguage.test.tsx'],
  // The shell reads its catalogs by path; its tests read main.cjs and the preload as text.
  'src/i18n/{locales,testLocales}/*/shell.json': ['electron/shellLanguage.cjs'],
  // The catalog tooling reads every catalog and status file by path, the real ones and its fixtures; the summary plugin through it.
  // These name the tooling's tests, not its modules: the Vite config imports the modules, so naming one runs the full suite.
  'src/i18n/{locales,testLocales}/*/*.json': ['scripts/catalog/catalogTools.test.ts', 'scripts/catalog/exportCorrections.test.ts', 'scripts/catalog/draftStep.test.ts', 'scripts/catalog/serverRoot.test.ts', 'src/i18n/languageSummary.test.ts'],
  'scripts/fixtures/{catalog,catalog-server}/**': ['scripts/catalog/catalogTools.test.ts', 'scripts/catalog/exportCorrections.test.ts', 'scripts/catalog/draftStep.test.ts', 'scripts/catalog/serverRoot.test.ts'],
  // The wrapper tests run the CLI as a child process, so no import reaches it.
  'scripts/catalog/{cli,server}.mjs': ['scripts/catalog/exportCorrections.test.ts', 'scripts/catalog/serverRoot.test.ts'],
  // Its test reads the catalog loaders' globs as text.
  'src/{i18n/app,i18n/siteStart,test/i18nSetup}.ts': ['src/i18n/nonUiCatalogFiles.test.ts'],
  'electron/main.cjs': ['electron/shellLanguage.test.mjs'],
  'electron/preload.cjs': ['electron/shellLanguage.bridge.test.mjs'],
  'electron/{updater,winUpdate,launcherHandoff}.cjs': ['electron/updater.test.mjs'],
  'hosting/site/{hero-turn,hero,tour}.js': ['scripts/lib/heroTurn.mjs', 'landing/pageScripts.test.ts'],
  'hosting/site/shots/hero/layout.js': ['landing/pageScripts.test.ts'],
  'hosting/steam/*/index.html': ['scripts/steamPolicies.test.mjs'],
  'src/lib/tts/g2p/cmudict.dict': ['src/lib/tts/phonemeStep.ts', 'src/lib/tts/arpabet.test.ts', 'src/lib/tts/textToPhonemes.test.ts', 'src/lib/tts/homographs.test.ts', 'src/lib/tts/homographs.wordTable.test.ts'],
  'src/lib/tts/g2p/*.onnx': ['src/lib/tts/phonemeStep.ts', 'src/lib/tts/g2pModel.test.ts'],
  'testing/g2p/pins.json': ['src/lib/tts/arpabet.test.ts'],
  'testing/g2p/sets/*.json': ['testing/g2p/score.mjs', 'testing/g2p/score.test.ts'],
  'testing/g2p/espeak-reference.json': ['testing/g2p/score.test.ts'],
  'src/defaultworlds/*.json': ['src/lib/bundledWorldText.ts', 'src/test/bundledWorldFiles.ts', 'src/lib/bundledPlayerStats.test.ts', 'src/lib/bundledOnMap.test.ts', 'src/lib/gateMemo.bundled.test.ts', 'src/lib/bundledWorlds.test.ts', 'src/views/GameViewer.bundledSaves.test.tsx', 'src/lib/gameActions/saveActions.bundledSaves.test.tsx', 'src/lib/ownerTreeParity.test.ts', 'src/lib/statToggleMigration.test.ts', 'src/lib/seedRule.bundled.test.ts', 'src/lib/shippedWorld.test.ts', 'scripts/shipBundledWorlds.test.ts', 'scripts/bundledWorldHashes.test.ts', 'scripts/bundledRevisions.test.ts', 'testing/baseline/harness/world-question-cases.ts', 'testing/baseline/harness/world-question-cases.test.ts', 'testing/baseline/harness/world-question-open-cases.test.ts'],
  'testing/baseline/world-question-control.json': ['testing/baseline/harness/world-question-control.ts', 'testing/baseline/harness/world-question-control.test.ts'],
  'src/lib/__parity__/*.json': ['src/lib/ownerTreeParity.test.ts'],
  'src/lib/formaquestion/__bodies__/*.json': ['src/lib/formaquestion/helpSession.parity.test.ts'],
  'src/test/requestRecording/recorded.json': ['src/test/requestRecording/requestRecording.test.tsx'],
  'src/defaultworlds/drone.json': ['scripts/captureScenes.test.ts', 'src/lib/droneSkills.test.ts', 'src/lib/droneWorld.test.ts', 'src/lib/statCodeRename.test.ts', 'testing/art-harness/artHarness.test.ts'],
  'src/components/setup/emberwatchCover.webp': ['src/components/setup/emberwatchCover.test.ts'],
  'src/defaultworlds/emberwatch.json': ['src/components/setup/emberwatchCover.test.ts', 'scripts/captureScenes.test.ts', 'src/lib/emberwatchWorld.test.ts', 'src/lib/emberwatchWorld.scripts.test.ts', 'src/views/GameViewer.emberwatchItems.test.tsx', 'src/components/game/GamePrompts.globalBlocks.test.ts', 'src/lib/testBench/rules.traitGateGrowth.test.ts', 'testing/baseline/harness/presenceCases.ts', 'testing/baseline/harness/presenceCases.test.ts'],
  'src/defaultworlds/slime.json': ['src/lib/slimeWorld.test.ts'],
  'src/defaultworlds/rampage.json': ['src/lib/rampageWorld.test.ts', 'src/components/game/GamePrompts.globalBlocks.test.ts', 'src/lib/gameActions/saveActions.entityPlaces.test.tsx'],
  'src/defaultworlds/open-chat.json': ['src/lib/openChatWorld.test.ts', 'src/components/game/GamePrompts.globalBlocks.test.ts'],
  'src/defaultworlds/sugarscape.json': ['src/lib/sugarscapeWorld.test.ts'],
  'src/defaultworlds/valentines.json': ['src/lib/valentinesWorld.test.ts', 'src/services/WorldStorageService.strippedSeed.test.ts'],
  'src/defaultworlds/veilwood.json': ['src/lib/veilwoodWorld.test.ts'],
  'src/lib/formaquestion/mascotAssets/*.webp': ['src/lib/formaquestion/mascotAssets.ts'],
  'testing/parity/turn-pipeline-parity.json': ['src/lib/turnPipeline/parityFixture.test.ts', 'src/lib/turnPipeline/parityTestInputs.ts'],
  'testing/baseline/{vane-hollow,retrieval-labels,retrieval-choice-labels,retrieval-scripts}.json': ['testing/baseline/harness/capturedTurns.ts', 'testing/baseline/harness/planning/cases.test.ts'],
  'testing/baseline/help-baseline-cases.json': ['testing/baseline/harness/help-baseline-cases.ts'],
  'testing/baseline/help-recall-blind-cases.json': ['testing/baseline/harness/help-recall-cases.ts'],
  'testing/baseline/harness/memory-story-*.json': ['testing/baseline/harness/memory-story.ts'],
  'testing/baseline/harness/memory-long-*.json': ['testing/baseline/harness/memory-long.ts', 'testing/baseline/harness/memory-long.test.ts'],
  // The probes' prompt fill bundles these with esbuild.
  'src/lib/{promptTemplate,promptVariables,promptHeader,promptFallbacks,builtinPlaceholders,outputLength}.ts': ['testing/baseline/harness/promptFill.test.ts'],
  'testing/baseline/help-intent-cases.json': ['testing/baseline/harness/help-intent-score.ts'],
  'src/lib/coref/__fixtures__/*': ['src/lib/coref/corefHost.test.ts', 'src/lib/coref/wordTokenizer.test.ts'],
  // The seed editor server serves this page, and its test fetches it.
  'testing/coref/seed-editor.html': ['testing/coref/seed-editor-server.mjs'],
  // The proxy forks the host as a child process instead of importing it.
  'electron/llmEngineHost.cjs': ['electron/llmEngineProxy.cjs'],
  // The fake llama-server replays the run recorded at the pinned tag; the stream parser test reads the same files.
  'electron/fixtures/llama-server/*.json': ['electron/fakeLlamaServer.mjs', 'src/lib/aiRequest/aiStream.llamaServer.test.ts'],
  'scripts/llamaServerPin.json': ['electron/fakeLlamaServer.mjs', 'scripts/fetchLlamaServer.mjs', 'electron/enginePin.cjs', 'electron/enginePin.test.mjs'],
  'scripts/fixtures/{site-game,trailer-chat}.json': ['scripts/captureScenes.test.ts'],
  'scripts/fixtures/llamaServerAssets.*.json': ['scripts/fetchLlamaServer.test.mjs'],
  // The pin load test runs the generator as a child process.
  'testing/editor-speed/genLargeWorld.mjs': ['src/test/pinWorld.ts'],
  // The notices test checks that each avatar file the notices name exists.
  'public/default-avatar.vrm': ['src/lib/avatarLicenseGate.bundledAvatars.test.ts', 'src/lib/avatarPublish.praline.test.ts', 'scripts/shipNotices.test.ts', 'src/lib/vrmTextureFailure.test.ts'],
  'build-assets/alternate-avatar.vrm': ['src/lib/avatarLicenseGate.bundledAvatars.test.ts', 'scripts/shipNotices.test.ts'],
  'build-assets/praline-avatar.vrm': ['src/lib/avatarLicenseGate.bundledAvatars.test.ts', 'src/lib/avatarPublish.praline.test.ts', 'scripts/shipNotices.test.ts'],
  // The notices test reads this config and, through the real root, this map.
  'vite.site.config.js': ['scripts/shipNotices.test.ts'],
  'legal/notices-map.json': ['scripts/shipNotices.test.ts'],
  'package-lock.json': ['src/components/ui/radixSingleCopy.test.ts'],
  '.github/workflows/ci.yml': ['scripts/ciWorkflow.test.mjs'],
  '.github/workflows/release.yml': ['scripts/bundledAvatarCheck.test.mjs', 'scripts/validateReleaseSummary.test.mjs'],
  // The parser test reads the seed by path; the validator test runs the script as a child process.
  'docs/whats-new/*.md': ['src/lib/whatsNew/releaseSummary.test.ts', 'scripts/validateReleaseSummary.test.mjs', 'src/components/whatsNew/WhatsNewHost.tsx', 'src/components/design-system/WhatsNewTilesReference.tsx'],
  'scripts/fixtures/release-summary/*.md': ['scripts/validateReleaseSummary.test.mjs'],
  '.github/workflows/pages.yml': ['scripts/bundledAvatarCheck.test.mjs'],
  'electron-builder.yml': ['electron/builderConfig.test.mjs', 'scripts/bundledAvatarCheck.test.mjs'],
  'vite.config.js': ['scripts/espeakCheck.test.mjs', 'scripts/bundledWorldImportCheck.test.mjs'],
  // The runner test loads this reporter by path through real vitest.
  'scripts/runOutcomeReporter.mjs': ['scripts/runTests.test.mjs'],
  // The rerun test starts the gate, its listing and its runner as child processes.
  'scripts/{affectedTests,gateNote,rerunListing,runOutcomeReporter,runTests,slowTestHistory,slowTestReporter,suiteReference,testResults,testRetry}.mjs': ['scripts/narrowedRerun.test.mjs', 'scripts/affectedTests.test.mjs'],
  // The --also test starts the gate as a child process, and it imports these too.
  'scripts/{narrowedRerun,testSelection}.mjs': ['scripts/affectedTests.test.mjs'],
  // The gate note test starts the lint gate as a child process.
  'scripts/{changedLint,testSelection}.mjs': ['scripts/gateNote.test.mjs'],
  // The replay test loads this reporter by path through real vitest.
  'scripts/selectedTestsReporter.mjs': ['scripts/selectionReplay.test.mjs'],
};

/** Each type snapshot test, which reads types through the compiler, with the kinds whose `<kind>.types.txt` and manifest `<kind>.files.txt` it writes. */
export const TYPE_SNAPSHOTS = {
  'src/lib/worldTypeSnapshot.test.ts': ['world'],
  'src/lib/saveTypeSnapshot.test.ts': ['save'],
  'src/lib/componentTypeSnapshot.test.ts': ['entity', 'dictionary'],
  'src/lib/smallKindTypeSnapshot.test.ts': ['mascot', 'prompt', 'toolPack', 'helpPreset', 'statTemplatePack'],
};

/** Files that pin the TypeScript version, which can change any closure's text. */
const COMPILER_PINS = ['package.json', 'package-lock.json'];

/** Each type snapshot manifest path mapped to its test. */
export const TYPE_MANIFESTS = Object.fromEntries(Object.entries(TYPE_SNAPSHOTS).flatMap(([test, kinds]) =>
  kinds.map((kind) => [path.posix.join(path.posix.dirname(test), '__snapshots__', `${kind}.files.txt`), test])));

/** The type snapshot tests a changed file selects: its own snapshot or manifest, a compiler pin, or a manifest listing it. */
const typeSnapshotTests = (file, manifests) => {
  if (COMPILER_PINS.includes(file)) return Object.keys(TYPE_SNAPSHOTS);
  const own = TYPE_MANIFESTS[file.replace(/\.types\.txt$/, '.files.txt')];
  const listing = [...manifests].filter(([, listed]) => listed?.has(file)).map(([manifest]) => TYPE_MANIFESTS[manifest]);
  return own ? [own, ...listing] : listing;
};

/** Each type snapshot manifest whose test exists, with its listed files read from the working tree; null when missing, empty or unreadable. */
export function typeManifestsOnDisk() {
  return new Map(Object.entries(TYPE_MANIFESTS).filter(([, test]) => existsSync(test)).map(([manifest]) => {
    try {
      const listed = readFileSync(manifest, 'utf8').split(/\r?\n/).filter(Boolean);
      return [manifest, listed.length ? new Set(listed) : null];
    } catch {
      return [manifest, null];
    }
  }));
}

const REQUIRE_CALL = /\brequire\(\s*([^)]*?)\s*\)/g;
const LITERAL = /^(['"])([^'"]+)\1$/;

/** The relative `require` targets of a CommonJS source, resolved against `file`, plus each call whose argument isn't a literal. */
export function cjsRequires(file, source) {
  const targets = [];
  const dynamic = [];
  for (const [call, argument] of source.matchAll(REQUIRE_CALL)) {
    const literal = argument.match(LITERAL);
    if (!literal) dynamic.push(call);
    else if (literal[2].startsWith('.')) targets.push(path.posix.join(path.posix.dirname(file), literal[2]));
  }
  return { targets, dynamic };
}

/** Each required CommonJS file mapped to the files that require it. `sources` maps repo paths to their text. */
export function requirersOf(sources) {
  const requirers = new Map();
  for (const [file, source] of Object.entries(sources)) {
    for (const target of cjsRequires(file, source).targets) {
      if (!requirers.has(target)) requirers.set(target, new Set());
      requirers.get(target).add(file);
    }
  }
  return requirers;
}

// Imports, requires, mocks and `new URL(..., import.meta.url)` worker and asset paths.
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\(\s*|\bvi\.(?:do)?mock\(\s*|\bnew URL\(\s*)['"]([^'"]+)['"]/g;
const GLOB_CALL = /import\.meta\.glob\s*(?:<[^>]*>)?\(\s*(\[(?:[^\]'"]|'[^']*'|"[^"]*")*\]|'[^']*'|"[^"]*")/g;
const QUOTED = /['"]([^'"]+)['"]/g;
const RESOLVED_EXTENSIONS = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', ...['ts', 'tsx', 'js', 'jsx', 'mjs'].map((extension) => `/index.${extension}`)];
const CODE_SOURCE = /\.(?:tsx?|jsx?|mjs|cjs)$/;

/** The repo path a relative, `@/` or root-relative specifier names, its query dropped; null for a package. */
export function specifierPath(file, specifier) {
  const bare = specifier.replace(/\?.*$/, '');
  if (bare.startsWith('@/')) return `src/${bare.slice(2)}`;
  if (bare.startsWith('.')) return path.posix.join(path.posix.dirname(file), bare);
  if (bare.startsWith('/')) return bare.slice(1);
  return null;
}

/**
 * The files whose imports or `import.meta.glob` patterns name a path in `gone`. Vitest can't walk an import to a file
 * that no longer exists, so these stand in for it. `sources` maps repo paths to their text.
 */
export function importersOfGone(gone, sources) {
  const goneSet = new Set(gone);
  const importsGone = (file, specifier) => {
    const target = specifierPath(file, specifier);
    return target !== null && RESOLVED_EXTENSIONS.some((extension) => goneSet.has(target + extension));
  };
  const globMatchesGone = (file, argument) => [...argument.matchAll(QUOTED)].some(([, pattern]) => {
    const target = specifierPath(file, pattern);
    return target !== null && gone.some((deleted) => path.posix.matchesGlob(deleted, target));
  });
  return Object.entries(sources)
    .filter(([file, source]) => [...source.matchAll(SPECIFIER)].some(([, specifier]) => importsGone(file, specifier))
      || [...source.matchAll(GLOB_CALL)].some(([, argument]) => globMatchesGone(file, argument)))
    .map(([file]) => file)
    .sort();
}

/** `importersOfGone` for the touched paths that are gone, read from the working tree's code files. */
export function importersOfGoneOnDisk(touched) {
  const gone = touched.filter((file) => !existsSync(file));
  if (!gone.length) return [];
  const files = gitFiles('ls-files', '--cached', '--others', '--exclude-standard').filter((file) => CODE_SOURCE.test(file) && existsSync(file));
  return importersOfGone(gone, Object.fromEntries(files.map((file) => [file, readFileSync(file, 'utf8')])));
}

/**
 * The paths to hand `vitest related`: the changed and `reached` files, everything they reach through the rules above, and ALWAYS_RUN.
 * Only a changed file selects type snapshot tests; a null in `manifests` (unreadable) selects its test whatever changed.
 */
export function relatedFiles(changed, requirers, { manifests = new Map(), reached = [] } = {}) {
  const out = new Set();
  const unreadable = [...manifests].filter(([, listed]) => !listed).map(([manifest]) => TYPE_MANIFESTS[manifest]);
  const queue = [...changed, ...reached, ...unreadable, ...changed.flatMap((file) => typeSnapshotTests(file, manifests))];
  while (queue.length) {
    const file = queue.pop();
    if (out.has(file)) continue;
    out.add(file);
    for (const [glob, files] of Object.entries(PATH_TRIGGERS)) if (path.posix.matchesGlob(file, glob)) queue.push(...files);
    queue.push(...(requirers.get(file) ?? []));
    const snapshot = file.match(/^(.*)__snapshots__\/(.+)\.snap$/);
    if (snapshot) queue.push(snapshot[1] + snapshot[2]);
  }
  for (const test of Object.keys(ALWAYS_RUN)) out.add(test);
  return [...out].sort();
}

/** Folders of catalog files, `<folder>/<language>/<namespace>.json`. No source imports one, so vitest never walks to it. */
export const CATALOG_DIRS = ['src/i18n/locales', 'src/i18n/testLocales'];

/** Folders whose sources can name a catalog key. A surface that reads the catalog adds its folder here. */
export const KEY_SOURCE_ROOTS = ['src', 'site', 'electron', 'landing'];

/** Files that can name a key: code, and HTML templates such as the landing page's `{{$.landing.…}}` markers. */
const KEY_SOURCE = /\.(?:tsx?|jsx?|mjs|cjs|html)$/;

/** The language and namespace of a catalog file, or null for any other path and for a non-UI file. */
export function catalogFile(file) {
  const dir = CATALOG_DIRS.find((root) => file.startsWith(`${root}/`));
  const match = dir && file.slice(dir.length + 1).match(/^([^/]+)\/([^/]+)\.json$/);
  return match && !NON_UI_CATALOG_FILES.includes(match[2]) ? { language: match[1], namespace: match[2] } : null;
}

const PLURAL_SUFFIX = /(?:_ordinal)?_(?:zero|one|two|few|many|other)$/;

/** Each leaf of a catalog as its dotted key, mapped to its text. */
const leaves = (node, prefix = '', out = new Map()) => {
  if (node === null || typeof node !== 'object' || Array.isArray(node)) return out.set(prefix, JSON.stringify(node));
  for (const [key, value] of Object.entries(node)) leaves(value, prefix ? `${prefix}.${key}` : key, out);
  return out;
};

/** The keys a call names whose text differs between two versions of a catalog, plural forms folded into their key. */
export function changedCatalogKeys(before, after) {
  const [old, now] = [leaves(before), leaves(after)];
  const changed = [...new Set([...old.keys(), ...now.keys()])].filter((key) => old.get(key) !== now.get(key));
  return [...new Set(changed.map((key) => key.replace(PLURAL_SUFFIX, '')))].sort();
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Selector segments, with any spacing or line break around each dot.
const selectorPath = (segments) => segments.map(escapeRegExp).join('\\s*\\.\\s*');

/** Selector paths that read the key: the key, a key under it, or a parent key read whole (`$.game.library`). */
const keyPatterns = (namespace, key) => {
  const segments = [namespace, ...key.split('.')];
  const parents = segments.slice(2).map((_, index) => segments.slice(0, index + 2));
  return [
    new RegExp(`\\.\\s*${selectorPath(segments)}(?![\\w$])`),
    ...parents.map((parent) => new RegExp(`\\.\\s*${selectorPath(parent)}(?![\\w$]|\\s*\\.)`)),
  ];
};

/** A selector that starts in the namespace, whatever its argument is called (`(p) => p.game`), or a template marker (`{{$.landing`). */
const namespacePattern = (namespace) => new RegExp(`(?:=>|\\{\\{(?:\\s*json)?)\\s*[\\w$]+\\s*\\.\\s*${escapeRegExp(namespace)}(?![\\w$])`);

/** The sources that name a changed key; `keys: null` stands for every key of the namespace. */
export function catalogReach(changes, sources) {
  const patterns = changes.flatMap(({ namespace, keys }) => (keys ? keys.flatMap((key) => keyPatterns(namespace, key)) : [namespacePattern(namespace)]));
  return Object.entries(sources).filter(([, text]) => patterns.some((pattern) => pattern.test(text))).map(([file]) => file).sort();
}

const parsed = (text) => {
  try {
    return { json: JSON.parse(text) };
  } catch {
    return null;
  }
};

/** The base's version of a file, or null when the base has none. */
const atBase = (base, file) => {
  try {
    return execFileSync('git', ['show', `${base}:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: GIT_BUFFER });
  } catch {
    return null;
  }
};

/**
 * The changed files without a `package.json` that differs from the base only in its npm scripts: no test or lint rule
 * reads those, and the file itself runs everything. A listed change has no base to compare, so it keeps the file.
 */
export function withoutScriptOnlyPackage(changed, base) {
  if (!changed.includes('package.json') || base.startsWith('@') || !existsSync('package.json')) return changed;
  const [old, now] = [parsed(atBase(base, 'package.json')), parsed(readFileSync('package.json', 'utf8'))];
  const rest = ({ json }) => JSON.stringify({ ...json, scripts: null });
  return old?.json && now?.json && rest(old) === rest(now) ? changed.filter((file) => file !== 'package.json') : changed;
}

/** The catalog changes among the touched paths, each with its changed keys or the reason they cannot be read. */
export function catalogChangesOnDisk(touched, base) {
  return touched.flatMap((file) => {
    const catalog = catalogFile(file);
    if (!catalog) return [];
    const whole = (reason) => [{ file, namespace: catalog.namespace, keys: null, reason }];
    if (!existsSync(file)) return whole('it was deleted or renamed');
    if (base.startsWith('@')) return whole('a listed change has no base to compare');
    const before = atBase(base, file);
    if (before === null) return whole('it is new');
    const [old, now] = [parsed(before), parsed(readFileSync(file, 'utf8'))];
    if (!old || !now) return whole('it is not valid JSON');
    return [{ file, namespace: catalog.namespace, keys: changedCatalogKeys(old.json, now.json) }];
  });
}

/** The sources a catalog change reaches, read from the working tree; each whole-namespace change says why on stderr. */
function catalogReachOnDisk(touched, base) {
  const changes = catalogChangesOnDisk(touched, base);
  if (!changes.length) return [];
  for (const { file, namespace, reason } of changes) {
    if (reason) console.error(`${file}: every source of the "${namespace}" namespace is related, because ${reason}.`);
  }
  return catalogReach(changes, keySourcesOnDisk());
}

/** Every file that can name a catalog key, read from the working tree: path → text. */
export function keySourcesOnDisk() {
  const files = gitFiles('ls-files', '--cached', '--others', '--exclude-standard', '--', ...KEY_SOURCE_ROOTS)
    .filter((file) => KEY_SOURCE.test(file) && existsSync(file));
  return Object.fromEntries(files.map((file) => [file, readFileSync(file, 'utf8')]));
}

/** The CommonJS requirers of the tracked `.cjs` files, read from the working tree. */
export function cjsRequirersOnDisk() {
  const cjs = Object.fromEntries(gitFiles('ls-files', '--', '*.cjs').filter((file) => existsSync(file)).map((file) => [file, readFileSync(file, 'utf8')]));
  return requirersOf(cjs);
}

/** `relatedFiles` read from the working tree, reaching deleted files' importers and the sources of catalog keys changed since `base`. */
export function relatedOnDisk(touched, base) {
  const changed = withoutScriptOnlyPackage(touched, base);
  const reached = [...importersOfGoneOnDisk(changed), ...catalogReachOnDisk(changed, base)];
  return relatedFiles(changed, cjsRequirersOnDisk(), { manifests: typeManifestsOnDisk(), reached });
}

/** The gate's options after `<base>`, or null when they do not parse; `also` holds each `--also <file>`, which `--list` refuses. */
export function gateOptions(args) {
  const also = [];
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] !== '--also') {
      rest.push(args[i]);
      continue;
    }
    const file = args[++i];
    if (!file || file.startsWith('-')) return null;
    also.push(file);
  }
  const mode = gateMode(rest);
  if (!mode || (mode.list && also.length)) return null;
  return { ...mode, also };
}

/** The mode options; a project run passes when it has no related file. */
function gateMode([flag, name, ...extra]) {
  if (extra.length) return null;
  if (flag === undefined) return { list: false, plan: false, vitest: [] };
  if (flag === '--list' && name === undefined) return { list: true, plan: false, vitest: [] };
  if (flag === '--plan' && name === undefined) return { list: false, plan: true, vitest: [] };
  if (flag === '--project' && name && !name.startsWith('-')) return { list: false, plan: false, vitest: ['--project', name, '--passWithNoTests'] };
  return null;
}
