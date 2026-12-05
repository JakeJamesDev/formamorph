// i18next-cli config. The project uses its lint for the hardcoded-string check only (scripts/hardcodedStrings.mjs).
// Imports nothing, so reading the area list never loads the CLI.

/** Globs of the areas whose text lives in the catalog. A hardcoded string inside one fails the lint. */
export const hardcodedStringAreas = [
  'src/components/corrections/**/*.tsx',
  'src/components/menu/CorrectionsDialog.tsx',
  'src/components/menu/CorrectionPickHost.tsx',
  'src/components/menu/ReviewersTab.tsx',
  'site/pages/TranslatePage.tsx',
];

export default {
  // The linter reads the primary language from these two, even with every catalog check off.
  locales: ['en'],
  extract: {
    input: hardcodedStringAreas,
    ignore: ['**/*.test.*', '**/*.spec.*'],
    primaryLanguage: 'en',
  },
  lint: {
    // Custom components (Button, Label) hold text as often as plain tags do.
    acceptedTags: 'all',
    ignoredTags: ['code', 'pre', 'kbd'],
    checkInterpolationParams: false,
    checkConcatenation: 'off',
    checkPunctuationConcatenation: 'off',
    checkTranslationPlaceholders: 'off',
    checkTransIndices: 'off',
  },
};
