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

/** Lines the cap doesn't judge. A `pending` one is help its ticket still has to decide. */
const EXEMPTIONS: HelpExemption[] = [
  { file: 'src/managers/LayeredImageEditor.tsx', source: '{layerNames(rig.entry)}', reason: "status: the image's Layer names" },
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
  { file: 'src/managers/StatManager.tsx', source: '{previewHint}', reason: 'help from a hook, why there is no preview', pending: '05' },
  { file: 'src/managers/TraitManager.tsx', source: '{previewHint}', reason: 'help from a hook, why there is no preview', pending: '05' },
  { file: 'src/managers/TraitLinkPanel.tsx', source: '{defaultHintFor(entity)}', reason: 'help from a function, varies by entity', pending: '05' },
  { file: 'src/components/editor/TraitAvailabilityRule.tsx', source: '{ruleSentence(trait)}', reason: 'help from a function, varies by choice', pending: '05' },
  { file: 'src/managers/WorldDetailsManager.tsx', source: '{note}', reason: "help from the panel's caller", pending: '07' },
];

/** Files not swept yet. Remove a file's line once no help line in it passes the cap. */
const PENDING: string[] = [
  'src/components/editor/HostGateField.tsx',
  'src/components/editor/ImageRuleCog.tsx',
  'src/components/modals/ImportComponentModal.tsx',
  'src/components/modals/StatCodeTemplateDialog.tsx',
  'src/managers/BodiesSection.tsx',
  'src/managers/DictionaryBookManager.tsx',
  'src/managers/DictionaryManager.tsx',
  'src/managers/DictionaryOverviewManager.tsx',
  'src/managers/EffectGroupManager.tsx',
  'src/managers/EffectManager.tsx',
  'src/managers/EntityFields.tsx',
  'src/managers/EntityPickCard.tsx',
  'src/managers/EntityTraitsMirror.tsx',
  'src/managers/GroupManager.tsx',
  'src/managers/ItemGroupManager.tsx',
  'src/managers/ItemManager.tsx',
  'src/managers/ItemRows.tsx',
  'src/managers/ItemScripts.tsx',
  'src/managers/KnownInField.tsx',
  'src/managers/LocationKnownHere.tsx',
  'src/managers/LocationManager.tsx',
  'src/managers/OnMapField.tsx',
  'src/managers/OpeningsPanel.tsx',
  'src/managers/PlaceholderCopyEditor.tsx',
  'src/managers/PlaceholderDetail.tsx',
  'src/managers/PlaceholderGroupManager.tsx',
  'src/managers/PlaceholderManager.tsx',
  'src/managers/PlaceholderOwnerPanel.tsx',
  'src/managers/ScopedPlaceholdersSection.tsx',
  'src/managers/StatGroupManager.tsx',
  'src/managers/StatManager.tsx',
  'src/managers/TraitManager.tsx',
  'src/managers/TraitScripts.tsx',
  'src/managers/WorldOverviewManager.tsx',
  'src/managers/WorldWeatherFields.tsx',
  'src/managers/useWorldOptionsAdapter.tsx',
  'src/managers/useWorldScriptsAdapter.tsx',
  'src/managers/useWorldToolsAdapter.tsx',
];

const root = process.cwd();
const isFile = (file: string) => existsSync(path.join(root, file)) && statSync(path.join(root, file)).isFile();
const scan = createHelpLineScan({
  read: (file) => (isFile(file) ? readFileSync(path.join(root, file), 'utf8') : null),
  resolve: (from, specifier) => {
    const base = specifier.startsWith('@/') ? `src/${specifier.slice(2)}`
      : specifier.startsWith('.') ? path.posix.join(path.posix.dirname(from), specifier) : null;
    return base && ([`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`, base].find(isFile) ?? null);
  },
});

const files = [
  ...FOLDERS.flatMap((folder) => globSync(`${folder}/**/*.tsx`, { cwd: root }).map((file) => file.replaceAll('\\', '/')).sort()),
  ...SHARED,
].filter((file) => !file.includes('.test.'));

describe('World Editor help lines', () => {
  it(`stay within ${MAX_WORDS} words`, () => {
    expect(helpCapFailures(files.flatMap(scan), EXEMPTIONS, PENDING, MAX_WORDS)).toEqual([]);
  });
});
