import js from '@eslint/js'
import globals from 'globals'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import tsdoc from 'eslint-plugin-tsdoc'
import regexp from 'eslint-plugin-regexp'
import { composedForwardRefRule } from './eslint/eslint.composed-forwardref.js'
import { elementIconImportRule } from './eslint/eslint.element-icon-import.js'
import { fieldCaptionPropRule } from './eslint/eslint.field-caption-prop.js'
import { literalGuardConfig } from './eslint/eslint.literal-guard.js'
import { moduleBoundaryRule } from './eslint/eslint.module-boundary.js'
import { noDirectIdbOpenRule } from './eslint/eslint.no-direct-idb-open.js'
import { noNativeScrollerRule } from './eslint/eslint.no-native-scroller.js'
import { noNativeTitleRule } from './eslint/eslint.no-native-title.js'
import { noPinnedCommitRule } from './eslint/eslint.no-pinned-commit.js'
import { noRawEntityListRule } from './eslint/eslint.no-raw-entity-list.js'
import { noRawEntityPlacesRule } from './eslint/eslint.no-raw-entity-places.js'
import { RAW_TEXT_SIZE_FILES, RAW_TEXT_SIZE_SELECTORS } from './eslint/eslint.raw-text-size.js'
import { sourceContractRule } from './eslint/eslint.source-contract.js'
import { typeOnlyModuleRule } from './eslint/eslint.type-only-module.js'

const formamorph = {
  rules: {
    'composed-forwardref': composedForwardRefRule,
    'element-icon-import': elementIconImportRule,
    'field-caption-prop': fieldCaptionPropRule,
    'module-boundary': moduleBoundaryRule,
    'no-direct-idb-open': noDirectIdbOpenRule,
    'no-native-scroller': noNativeScrollerRule,
    'no-native-title': noNativeTitleRule,
    'no-pinned-commit': noPinnedCommitRule,
    'no-raw-entity-list': noRawEntityListRule,
    'no-raw-entity-places': noRawEntityPlacesRule,
    'source-contract': sourceContractRule,
    'type-only-module': typeOnlyModuleRule,
  },
}

const TESTS = ['**/*.test.{ts,tsx}']

/** The game's files under `src/`, which read the whole world. Every other file is the editor's. */
const GAME_WORLD_READERS = [
  'components/game/',
  'components/aiContext/AiContextDialogBody.tsx',
  'views/GameViewer.tsx',
  'views/EnterWorldFlow.tsx',
  'views/CharacterCustomization.tsx',
  'views/MainMenu.tsx',
  'contexts/GameDataContext.tsx',
  'contexts/GameplayContext.tsx',
  'contexts/PlaceholderSessionContext.tsx',
  'contexts/usePlayView.ts',
  'lib/gameActions/',
  'lib/saveWriter.ts',
  'lib/useAvatarEdit.ts',
  'lib/useInPlayWorld.ts',
  'lib/useNarrationPrompt.ts',
  'lib/usePlaceholderResolver.ts',
  'lib/usePlayAvatars.ts',
  'lib/usePlayOpening.ts',
  'lib/useResolvedWorld.ts',
  'lib/useViewedGates.ts',
  'lib/useVrmSourceUrl.ts',
  'test/',
]

// The Test Bench folder, plus each direct import of its rule pass that runs a regex, and the entity matcher its
// trigger trace runs. A new such import belongs here.
export const TEST_BENCH_REGEX_FILES = [
  'src/lib/testBench/**/*.{ts,tsx}',
  'src/lib/blueprintChips.ts',
  'src/lib/entityMatch.ts',
  'src/lib/imageBytes.ts',
  'src/lib/mediaGallery.ts',
  'src/lib/mediaIndex.ts',
  'src/lib/mediaList.ts',
  'src/lib/placeholders.ts',
  'src/lib/placementLetters.ts',
  'src/lib/statCodeNames.ts',
  'src/lib/statCodeWriteScan.ts',
  'src/lib/utils.ts',
]

const STEP_REASON = 'a migration step is not a way in. Call migrateLibraryEntity or migrateLibraryDictionary, so no caller builds its own chain.'

/** A file's contract with the full-screen window: every surface shares one header, close button and animation. */
const fullScreenContract = (files, options) => ({
  files,
  plugins: { formamorph },
  rules: {
    'formamorph/source-contract': ['error', { ...options, reason: 'every full-screen surface goes through the shared shell.' }],
  },
})

export default tseslint.config(
  // 'out' is the Cloudflare Pages upload root the deploy assembles: a copy of dist beside the site.
  // '.scratch' is throwaway work, including vendored third-party source to test against.
  // 'android' is the native project; `cap sync` copies the built bundle into it.
  // `.claude/worktrees` holds other sessions' checkouts; each lints itself.
  // 'marketing' holds standalone packages with their own dependencies and scripts.
  { ignores: ['dist', 'site-dist', 'out', 'coverage', 'release', 'release-steam', 'docs-api', '.scratch', '.stryker-tmp', 'testing/open-speed/.build', 'testing/editor-speed/.build', 'android', '.claude/worktrees', 'marketing', 'worlds-wip'] },
  {
    files: ['*.config.js'],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    settings: { react: { version: '18.3' } },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
      'react/jsx-no-target-blank': 'off',
      'react/prop-types': 'off',
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [...tseslint.configs.recommended],
    plugins: { tsdoc },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { ignoreRestSiblings: true, argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // Validate TSDoc microsyntax only — does not require docs, so prose-only blocks pass clean.
      'tsdoc/syntax': 'warn',
    },
  },
  {
    // The primitives are tokenized too, so nothing is exempt: sizes live in tailwind.config.js alone.
    files: [RAW_TEXT_SIZE_FILES],
    rules: { 'no-restricted-syntax': ['error', ...RAW_TEXT_SIZE_SELECTORS] },
  },
  {
    // A value here would make every importer of the barrel depend on every types file.
    files: ['src/types/**/*.ts'],
    ignores: ['src/types/**/*.d.ts'],
    plugins: { formamorph },
    rules: { 'formamorph/type-only-module': 'error' },
  },
  {
    files: ['src/**/*.tsx'],
    plugins: { formamorph },
    rules: { 'formamorph/composed-forwardref': 'error' },
  },
  {
    // The account site is a second UI surface, so a browser tooltip can't come back there either.
    files: ['src/**/*.tsx', 'site/**/*.tsx'],
    plugins: { formamorph },
    rules: { 'formamorph/no-native-title': 'error' },
  },
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx}'],
    plugins: { formamorph },
    rules: { 'formamorph/no-pinned-commit': 'error' },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: TESTS,
    plugins: { formamorph },
    rules: {
      'formamorph/no-native-scroller': 'error',
      'formamorph/element-icon-import': 'error',
      'formamorph/module-boundary': [
        'error',
        {
          module: 'statCodeExecutor',
          names: ['executeStatCode'],
          except: ['lib/sandboxSnapshot.ts', 'lib/statCodeExecutor.ts', 'test/'],
          reason: "only the Sandbox Snapshot calls the executor, so no caller assembles a Script's world its own way.",
        },
        {
          module: 'version',
          names: ['WORLD_STEPS', 'migrateEntryKeys', 'migrateEntityRequirements', 'migrateEntityMorphBindings', 'dropEntityStartLocation', 'migrateEntityRoutine', 'migrateEntityStatFields', 'migrateEntityStatScripts'],
          except: ['lib/version.ts'],
          reason: STEP_REASON,
        },
        {
          module: 'entityImages',
          names: ['migrateEntityImages'],
          except: ['lib/entityImages.ts', 'lib/version.ts', 'lib/locationImages.ts'],
          reason: 'a migration step is not a way in. Call migrateLibraryEntity or migrateLibraryDictionary; only location galleries call the image step.',
        },
        {
          module: 'scriptTextMigration',
          names: ['migrateEntityScriptText'],
          except: ['lib/scriptTextMigration.ts', 'lib/version.ts'],
          reason: STEP_REASON,
        },
        {
          module: 'traitRowMigration',
          names: ['migrateEntityTraitRows'],
          except: ['lib/traitRowMigration.ts', 'lib/version.ts'],
          reason: STEP_REASON,
        },
        {
          module: 'statToggleMigration',
          names: ['migrateEntityStatToggles'],
          except: ['lib/statToggleMigration.ts', 'lib/version.ts'],
          reason: STEP_REASON,
        },
        {
          module: 'GameDataContext',
          names: ['useGameData', 'useGameDataOptional'],
          except: GAME_WORLD_READERS,
          reason: 'an editor file reads single values from authoredWorldStore, so one change redraws only what shows it.',
        },
        {
          module: 'authoredWorldStore',
          names: ['useLiveWorldData'],
          except: ['lib/testBench/useTestBench.ts', 'views/worldEditor/TourHost.tsx', 'components/authoringTour/InPlayPane.tsx', 'test/'],
          reason: 'it redraws on every world change. Read single values; only the Test Bench run, the tour run and the In Game pane need the whole world.',
        },
        {
          module: 'bundledDocsIndex',
          dynamicOnly: ['lib/docs/loadDocsIndex.ts'],
          reason: 'only loadDocsIndex names it, through a dynamic import, which keeps the docs out of the start chunk.',
        },
      ],
    },
  },
  {
    // The helper, the world library's own open, and the desktop reader's page code.
    files: ['src/**/*.{ts,tsx}', 'site/**/*.{ts,tsx}', 'electron/**/*.{js,cjs,mjs}'],
    ignores: ['**/*.test.{ts,tsx,mjs}', 'src/test/**', 'src/lib/idb.ts', 'src/lib/worldLibrary.ts', 'electron/profileMergeSource.cjs'],
    plugins: { formamorph },
    rules: { 'formamorph/no-direct-idb-open': 'error' },
  },
  {
    files: ['src/views/GameViewer.tsx', 'src/components/game/**/*.{ts,tsx}'],
    ignores: TESTS,
    plugins: { formamorph },
    rules: { 'formamorph/no-raw-entity-list': 'error' },
  },
  {
    // The one type-aware rule: it tells an entity's `locations` from a world's by the declaring type.
    files: ['src/**/*.{ts,tsx}'],
    ignores: [...TESTS, 'src/lib/entityPlaces.ts'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    plugins: { formamorph },
    rules: { 'formamorph/no-raw-entity-places': 'error' },
  },
  {
    files: ['src/managers/*.tsx'],
    ignores: TESTS,
    plugins: { formamorph },
    rules: { 'formamorph/field-caption-prop': 'error' },
  },
  {
    // The site reuses these components, so they report through their notify prop, never a toast library.
    files: ['src/components/menu/{MyFeedbackSection,MyFeedbackTab,FeedbackList,FeedbackThreadView,FeedbackDialog,FeedbackEditDialog}.tsx'],
    rules: {
      'no-restricted-imports': ['error', 'react-toastify', '@/lib/linkToast', '@/lib/feedbackToast'],
    },
  },
  {
    // The Save Codec stays pure: no React, no toast, no play log, no storage.
    files: ['src/lib/saveCodec.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['react', 'react/*', 'react-*', '**/*Toast', '**/*toast*', '**/playLog', '**/dbUtils', '**/services/**', '**/contexts/**'],
          message: 'The gameplay provider owns this, not the Save Codec.',
        }],
      }],
    },
  },
  {
    files: ['src/lib/formaquestion/helpSession.ts'],
    plugins: { formamorph },
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', { patterns: [{ regex: '/helpSettings$', allowTypeImports: true }] }],
      'formamorph/source-contract': [
        'error',
        {
          forbids: ['DEFAULT_HELP_SETTINGS', 'HELP_LOOKUP_MODE', 'HELP_KEYWORD_SOURCE', 'HELP_AI_PICKS_SOURCE', 'HELP_SEMANTIC_SOURCE', 'HELP_HISTORY_EXCHANGES', 'HELP_MAX_TOKENS'],
          reason: 'every value the help session reads comes from the question.',
        },
      ],
    },
  },
  fullScreenContract(['src/components/prompt/CodeArea.tsx', 'src/components/prompt/PromptField.tsx', 'src/components/PanelShell.tsx'], {
    renders: ['FullscreenShell'],
    forbids: ['dialogFullHeight'],
  }),
  fullScreenContract(['src/components/modals/SettingsModal.tsx', 'src/components/formaquestion/FormaquestionPromptsTab.tsx', 'src/components/formaquestion/FormaquestionMascotTab.tsx'], {
    renders: ['PanelShell'],
    forbids: ['FullscreenShell', 'dialogFullHeight'],
  }),
  // Its footer holds the save, so a raised overlay would cover it. It resizes in place on the same animation.
  fullScreenContract(['src/components/modals/EditTextModal.tsx'], { requires: ['useMorphResize', 'hideClose'] }),
  {
    // animate-ui's registry source, copied as is. Its icons take `ref` as a React 19 prop and spread it on
    // the svg, and its `<style precedence>` is a React 19 resource prop.
    files: ['src/components/game/statusGlyphs/animate-ui/**'],
    rules: {
      'formamorph/composed-forwardref': 'off',
      'react/no-unknown-property': ['error', { ignore: ['precedence'] }],
      'react-refresh/only-export-components': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    // Tests carry non-TSDoc block comments (e.g. the `@vitest-environment` pragma) — skip tsdoc there.
    files: ['**/*.test.{ts,tsx}', '**/*.spec.{ts,tsx}'],
    rules: { 'tsdoc/syntax': 'off' },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { regexp },
    rules: {
      'regexp/no-super-linear-backtracking': 'warn',
      'regexp/no-super-linear-move': 'warn',
    },
  },
  {
    // These run on world text: a slow one stalls the Issues list, or the trigger trace on the main thread.
    files: TEST_BENCH_REGEX_FILES,
    rules: {
      'regexp/no-super-linear-backtracking': 'error',
      'regexp/no-super-linear-move': 'error',
    },
  },
  ...literalGuardConfig(),
)
