import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { useDictionaryStore } from '@/contexts/DictionaryStoreContext';
import { focusOn } from '@/lib/formaquestion/helpFocus';
import { useEditingDraft } from '@/lib/useEditingDraft';
import { Checkbox } from "@/components/ui/checkbox";
import { PanelTabContent, PanelTabs } from "@/components/ui/panel-tabs";
import type { SurfaceLedgerName } from "@/components/ui/surface";
import { KeywordChips } from "@/components/KeywordChips";
import { InfoLabel } from "@/components/editor/InfoLabel";
import PlaceholderField, { PlaceholderNameField } from "@/components/prompt/PlaceholderField";
import { useEditorMode } from '@/lib/editorMode';
import {
  dictionaryPanelTabsFor, dictionaryTabForField, type DictionaryPanelTab,
} from '@/views/dictionaryPanelTabs';
import type { DictionaryEntry, FocusFieldHint, Placeholder } from '@/types';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';

/** The ⓘ body beside Trigger Keywords: what they do, then the chip editor's own controls. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its fields; a reload costs nothing here
export const keywordsInfo = (): string => i18n.t(($) => $.editor.dictionaryManager.keywordsInfo);

/** The long form behind the Activation ⓘ: one line per switch. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its fields; a reload costs nothing here
export const activationInfo = (): string => i18n.t(($) => $.editor.dictionaryManager.activationInfo);

/** The ⓘ body beside an entry's Name. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its fields; a reload costs nothing here
export const entryNameInfo = (): string => i18n.t(($) => $.editor.dictionaryManager.entryNameInfo);

/** The ⓘ body beside Scan Depth. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its fields; a reload costs nothing here
export const scanDepthInfo = (): string => i18n.t(($) => $.editor.dictionaryManager.scanDepthInfo);

/** The ⓘ body beside Secondary Keywords: what each pair of the two switches does. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its fields; a reload costs nothing here
export const secondaryKeywordsInfo = (): string => i18n.t(($) => $.editor.dictionaryManager.secondaryKeywordsInfo);

/** The entry switches a check row writes. */
type CheckField = 'matchWholeWords' | 'caseSensitive' | 'constant' | 'useRegex' | 'recursive' | 'secondaryAll' | 'secondaryExclude';

/** A compact labeled checkbox for the entry panel's switch rows. */
function CheckRow({ field, label, checked, onChange }: { field: CheckField; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-label" {...fieldFrame(field)}>
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      {label}
    </label>
  );
}

/**
 * Right-panel editor for one dictionary entry: its fields split across Details and Matching.
 *
 * Both hosts mount this one panel — the World Editor and the library's dictionary editor — so the chosen tab
 * arrives as a prop and each host holds it for as long as its own session lasts. Matching is Advanced only,
 * which leaves Simple mode a single tab and so no strip at all.
 *
 * `focusField` is the search target the find bar just navigated to. A hit on a tab that isn't showing has no
 * field to mark, so the panel opens the owning tab; the same hint the other four panels take. The library
 * editor has no Find and passes none.
 */
const DictionaryManager = ({ entry, placeholders = [], ownerId, tab, onTabChange, focusField, surfaceTabs }: {
  /** The tab ledger this panel reports under, for a host that has one. */
  surfaceTabs?: SurfaceLedgerName;
  entry: DictionaryEntry;
  placeholders?: Placeholder[];
  /** The book this entry belongs to, as the owner of its fields — see `ownerId` on `PlaceholderField`.
   *  World Editor only; a library book owns everything it carries. */
  ownerId?: string;
  tab: DictionaryPanelTab;
  onTabChange: (tab: DictionaryPanelTab) => void;
  focusField?: FocusFieldHint | null;
}) => {
  const { t } = useTranslation('editor');
  const { updateDictionaryEntry } = useDictionaryStore();
  const { draft: editingEntry, setField: handleChange } = useEditingDraft<DictionaryEntry>(entry, updateDictionaryEntry);
  const { advanced } = useEditorMode();

  // Store a numeric field, clearing it (undefined) when the input is blank or not a number.
  const handleNumber = (field: 'scanDepth', raw: string) => {
    const n = raw === '' ? undefined : Number(raw);
    handleChange(field, n != null && Number.isFinite(n) ? n : undefined);
  };

  const tabs = dictionaryPanelTabsFor(advanced);

  // Before the reveal, which is a timer behind this render: the field it looks for has to be mounting by
  // then. A key no tab claims leaves the panel where the author put it, and so does a hit on a tab this mode
  // doesn't offer — Simple can find a secondary keyword, and Matching is not there to open.
  useEffect(() => {
    const owning = focusField ? dictionaryTabForField(focusField.fieldKey) : null;
    if (owning && tabs.some((item) => item.value === owning)) onTabChange(owning);
    // Only a new hint moves the panel. `tabs` is left out on purpose: re-running when the mode widens would
    // act on the last hint again and open a tab the author never asked for.
  }, [focusField, onTabChange]); // eslint-disable-line react-hooks/exhaustive-deps -- only a new hint moves the panel

  if (!editingEntry) return null;

  // A regex keyword uses braces as quantifiers (`\d{2}`), so the `{` typeahead would fire mid-pattern.
  // Regex entries keep literal keyword fields; a pattern built out of a placeholder isn't a combination
  // worth trading that for.
  const chipPlaceholders = editingEntry.useRegex ? undefined : placeholders;
  const keywords = editingEntry.key ?? [];
  // Secondary keywords share the trigger-keyword chip UI and the same array shape; empty clears the field.
  const secondaryKeywords = editingEntry.secondaryKeys ?? [];
  const handleSecondaryChange = (arr: string[]) => handleChange('secondaryKeys', arr.length ? arr : undefined);
  const toggle = (field: CheckField) => (v: boolean) => handleChange(field, v);

  const detailsPanel = (
    <>
      {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
      <div className="space-y-2" data-tour-anchor="dictionary-name" {...fieldFrame('name')}>
        <InfoLabel field={t(($) => $.editor.dictionaryManager.name)} info={entryNameInfo()} />
        <PlaceholderNameField
          value={editingEntry.name ?? ''}
          // eslint-disable-next-line i18next/no-literal-string -- entry field key, not text
          onChange={(v) => handleChange('name', v)}
          placeholders={placeholders}
          ownerId={ownerId}
          placeholder={t(($) => $.editor.dictionaryManager.namePlaceholder)}
          ariaLabel={t(($) => $.editor.dictionaryManager.name)}
        />
      </div>
      {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
      <div className="space-y-2" {...fieldFrame('key')}>
        <InfoLabel field={t(($) => $.editor.dictionaryManager.triggerKeywords)} info={keywordsInfo()} />
        {/* eslint-disable-next-line i18next/no-literal-string -- entry field key, not text */}
        <KeywordChips keywords={keywords} onChange={(key) => handleChange('key', key)} placeholders={chipPlaceholders} ownerId={ownerId} offerCommaSplit={!editingEntry.useRegex} />
        {/* The two switches that modify these keywords, kept beside them: they are also the only matching
            switches Simple mode shows. */}
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <CheckRow field="matchWholeWords" label={t(($) => $.editor.dictionaryManager.wholeWords)} checked={!!editingEntry.matchWholeWords} onChange={toggle('matchWholeWords')} />
          <CheckRow field="caseSensitive" label={t(($) => $.editor.dictionaryManager.caseSensitive)} checked={!!editingEntry.caseSensitive} onChange={toggle('caseSensitive')} />
        </div>
      </div>
      <PlaceholderField
        label={t(($) => $.editor.dictionaryManager.value)}
        // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
        historyField="value"
        value={editingEntry.value || ''}
        // eslint-disable-next-line i18next/no-literal-string -- entry field key, not text
        onChange={(v) => handleChange('value', v)}
        placeholders={placeholders}
        ownerId={ownerId}
        resizable
        tourAnchor="dictionary-value"
      />
    </>
  );

  const matchingPanel = (
    <>
      <div className="space-y-2">
        <InfoLabel field={t(($) => $.editor.dictionaryManager.activation)} info={activationInfo()} />
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <CheckRow field="constant" label={t(($) => $.editor.dictionaryManager.alwaysInject)} checked={!!editingEntry.constant} onChange={toggle('constant')} />
          <CheckRow field="useRegex" label={t(($) => $.editor.dictionaryManager.regex)} checked={!!editingEntry.useRegex} onChange={toggle('useRegex')} />
          <CheckRow field="recursive" label={t(($) => $.editor.dictionaryManager.recursive)} checked={!!editingEntry.recursive} onChange={toggle('recursive')} />
        </div>
      </div>
      <div className="space-y-2" {...fieldFrame('scanDepth')}>
        <InfoLabel field={t(($) => $.editor.dictionaryManager.scanDepth)} info={scanDepthInfo()} />
        <WorldInput type="number" min={0} value={editingEntry.scanDepth ?? ''} onChange={(e) => handleNumber('scanDepth', e.target.value)} placeholder={t(($) => $.editor.dictionaryManager.allHistory)} />
      </div>
      <div className="space-y-2" {...fieldFrame('secondaryKeys')}>
        <InfoLabel field={t(($) => $.editor.dictionaryManager.secondaryKeywords)} info={secondaryKeywordsInfo()} />
        <KeywordChips keywords={secondaryKeywords} onChange={handleSecondaryChange} placeholders={chipPlaceholders} ownerId={ownerId} placeholder={t(($) => $.editor.dictionaryManager.secondaryPlaceholder)} offerCommaSplit={!editingEntry.useRegex} />
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <CheckRow field="secondaryAll" label={t(($) => $.editor.dictionaryManager.requireAll)} checked={!!editingEntry.secondaryAll} onChange={toggle('secondaryAll')} />
          <CheckRow field="secondaryExclude" label={t(($) => $.editor.dictionaryManager.exclude)} checked={!!editingEntry.secondaryExclude} onChange={toggle('secondaryExclude')} />
        </div>
      </div>
    </>
  );

  const panels: Record<DictionaryPanelTab, ReactNode> = { details: detailsPanel, matching: matchingPanel };


  return (
    <PanelTabs tabs={tabs} value={tab} onValueChange={onTabChange} stripLabel={t(($) => $.editor.dictionaryManager.fieldsStrip)} surfaceTabs={surfaceTabs} focus={focusOn('dictionary', entry, placeholders)}>
      {tabs.map((item) => (
        <PanelTabContent key={item.value} value={item.value}>{panels[item.value]}</PanelTabContent>
      ))}
    </PanelTabs>
  );
};

export default DictionaryManager;
