import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { Info } from 'lucide-react';
import { ELEMENT_ICONS } from '@/lib/elementIcons';

export const DICTIONARY_EDITOR_TABS = [
  { value: 'overview', label: fixedEnglish('Overview'), icon: Info },
  { value: 'dictionary', label: fixedEnglish('Dictionary'), icon: ELEMENT_ICONS.dictionary },
  { value: 'placeholders', label: fixedEnglish('Placeholders'), icon: ELEMENT_ICONS.placeholder },
] as const;

export type DictionaryEditorTab = (typeof DICTIONARY_EDITOR_TABS)[number]['value'];

/** The tab name the player reads; `label` stays fixed English for the surface labels. */
export function dictionaryEditorTabLabel(tab: DictionaryEditorTab): string {
  switch (tab) {
    case 'overview': return i18n.t(($) => $.game.editorTabs.dictionaryEditor.overview);
    case 'dictionary': return i18n.t(($) => $.game.editorTabs.dictionaryEditor.dictionary);
    case 'placeholders': return i18n.t(($) => $.game.editorTabs.dictionaryEditor.placeholders);
  }
}
