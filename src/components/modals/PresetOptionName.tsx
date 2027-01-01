import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PatreonMark } from '@/components/PatreonMark';
import { PATREON_OFFERS_ENABLED } from '@/lib/featureFlags';
import { isFormamorphAiId } from '@/lib/textEndpointPresets';

/** A text preset's row in a list or picker. Formamorph AI wears the Patreon Mark after the text. */
export function PresetOptionName({ id, children }: { id: string | null | undefined; children: ReactNode }) {
  const { t } = useTranslation('settings');
  if (!PATREON_OFFERS_ENABLED || !id || !isFormamorphAiId(id)) return <>{children}</>;
  return (
    <span className="flex items-center gap-2">
      {children}
      <PatreonMark label={t(($) => $.settings.presetOptionName.supporterPreset)} />
    </span>
  );
}
