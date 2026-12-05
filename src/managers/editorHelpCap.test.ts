import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createHelpLineScan, helpCapFailures, type HelpExemption } from '@/test/helpLineScan';

/** The Writing Guide's help-line cap. */
const MAX_WORDS = 12;

const FOLDERS = ['src/managers', 'src/components/editor'];

/** Dialogs and fields the World Editor shares with other surfaces. */
const SHARED = [
  'src/components/EmptyListHint.tsx',
  'src/components/ItemIconPicker.tsx',
  'src/components/TagsField.tsx',
  'src/components/TransitionControls.tsx',
  'src/components/listEditorHooks.tsx',
  'src/components/modals/AddFromLibraryModal.tsx',
  'src/components/modals/DictionaryEditorModal.tsx',
  'src/components/modals/EntityEditorModal.tsx',
  'src/components/modals/ImportComponentModal.tsx',
  'src/components/modals/StatCodeTemplateDialog.tsx',
  'src/components/prompt/PlaceholderField.tsx',
  'src/components/prompt/PromptField.tsx',
  'src/components/ui/multi-select.tsx',
  'src/views/WorldEditor.tsx',
];

/** Lines the cap doesn't judge. */
const EXEMPTIONS: HelpExemption[] = [
  { file: 'src/managers/LayeredImageEditor.tsx', source: '{layerNames(rig.entry)}', reason: "status: the image's Layer names" },
  {
    file: 'src/managers/PlaceholderDetail.tsx',
    source: 'This copy&apos;s blueprint isn&apos;t in this card, so its values can&apos;t be shown. Add the entity to a world that has the blueprint to edit the copy.',
    reason: "status: why the copy's values don't show, and the way to edit them",
  },
  { file: 'src/managers/useWorldOpeningsEditor.tsx', source: '<MapPinOff className="h-3.5 w-3.5 shrink-0" aria-hidden />{noStart}', reason: 'warning: the owner has no Starting Location' },
  { file: 'src/managers/useWorldStatsAdapter.tsx', source: 'emptyHint', reason: 'empty state: an EmptyListHint' },
  { file: 'src/managers/useWorldToolsAdapter.tsx', source: '{clash}', reason: 'warning: the Tool clashes with another' },
  { file: 'src/managers/useWorldToolsAdapter.tsx', source: '{tool.description}', reason: "authored text: the Tool's description" },
  { file: 'src/components/editor/CodeRenameOffer.tsx', source: '{whereText(reference.box, reference.line)}', reason: 'status: where the reference is' },
  { file: 'src/components/editor/ImageRuleCog.tsx', source: '{text}', reason: "status: the image's rule in words" },
  { file: 'src/components/TransitionControls.tsx', source: '{copy.reducedMotion}', reason: 'status: reduced motion overrides the transition' },
  { file: 'src/components/modals/AddFromLibraryModal.tsx', source: '{emptyMessage}', reason: "empty state: the caller's words" },
  { file: 'src/components/modals/StatCodeTemplateDialog.tsx', source: '{selected.description}', reason: "authored text: the template's description" },
  { file: 'src/components/ui/multi-select.tsx', source: '{placeholder}', reason: "box placeholder: the caller's words" },
  { file: 'src/managers/StatManager.tsx', source: '{previewHint}', reason: 'status: why there is no preview' },
  { file: 'src/managers/TraitManager.tsx', source: '{previewHint}', reason: 'status: why there is no preview' },
];

const root = process.cwd();
const locales = path.join(root, 'src/i18n/locales/en');
const namespaces = new Map<string, unknown>();
/** The English text at a key path, read from the namespace's catalog file. */
const catalog = ([namespace, ...keys]: readonly string[]): string | null => {
  const file = path.join(locales, `${namespace}.json`);
  if (!namespaces.has(namespace)) namespaces.set(namespace, isFile(path.relative(root, file)) ? JSON.parse(readFileSync(file, 'utf8')) : null);
  const value = keys.reduce<unknown>((at, key) => (at && typeof at === 'object' ? (at as Record<string, unknown>)[key] : undefined), namespaces.get(namespace));
  return typeof value === 'string' ? value : null;
};
const isFile = (file: string) => existsSync(path.join(root, file)) && statSync(path.join(root, file)).isFile();
const scan = createHelpLineScan({
  read: (file) => (isFile(file) ? readFileSync(path.join(root, file), 'utf8') : null),
  resolve: (from, specifier) => {
    const base = specifier.startsWith('@/') ? `src/${specifier.slice(2)}`
      : specifier.startsWith('.') ? path.posix.join(path.posix.dirname(from), specifier) : null;
    return base && ([`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`, base].find(isFile) ?? null);
  },
  catalog,
});

const files = [
  ...FOLDERS.flatMap((folder) => globSync(`${folder}/**/*.tsx`, { cwd: root }).map((file) => file.replaceAll('\\', '/')).sort()),
  ...SHARED,
].filter((file) => !file.includes('.test.'));

describe('World Editor help lines', () => {
  it(`stay within ${MAX_WORDS} words`, () => {
    expect(helpCapFailures(files.flatMap(scan), EXEMPTIONS, MAX_WORDS)).toEqual([]);
  });
});
