import { useTranslation } from 'react-i18next';
import { useSettings } from '@/contexts/SettingsContext';

/** The active prompt preset's name, whether its prompts are read-only, and the way out of that: duplicate it and open the copy. */
export function usePresetLock() {
  const { t } = useTranslation('settings');
  const { builtinPresets, promptPresets, activePresetId, activePresetIsBuiltIn, duplicatePreset } = useSettings();
  const presetName = [...builtinPresets, ...promptPresets].find((p) => p.id === activePresetId)?.name ?? '';
  return {
    presetName,
    readOnly: activePresetIsBuiltIn,
    /** What is read-only, for the notice. Absent on an editable preset. */
    readOnlyReason: activePresetIsBuiltIn ? t(($) => $.settings.settingsModal.presetReadOnly, { name: presetName }) : undefined,
    /** A copy takes its name from the original, so it needs no dialog. */
    duplicate: () => duplicatePreset(t(($) => $.settings.settingsModal.presetCopyName, { name: presetName })),
  };
}
