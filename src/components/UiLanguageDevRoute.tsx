import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SHIPPED_UI_LANGUAGES } from '@/i18n/app';
import { deviceLanguages, readSavedUiLanguage, setUiLanguage } from '@/i18n/uiLanguage';
import type { DevRoute } from '@/lib/devRouter';
import { useMountedRef } from '@/lib/useMountedRef';

/**
 * DEV-only: applies `#dev?uiLanguage=<tag>` (`none` clears the saved choice), and with `probe=uiLanguage`
 * pins a readout of the picked UI Language and its inputs, for a device where no tooling reaches.
 */
export function UiLanguageDevRoute({ route }: { route: DevRoute | null }) {
  const requested = route?.uiLanguage;
  const mounted = useMountedRef();
  // Read again after each apply, so the readout follows a choice that leaves the picked language as it was.
  const [saved, setSaved] = useState(readSavedUiLanguage);
  useEffect(() => {
    if (!import.meta.env.DEV || !requested) return;
    void setUiLanguage(requested === 'none' ? null : requested, SHIPPED_UI_LANGUAGES).then(() => {
      if (mounted.current) setSaved(readSavedUiLanguage());
    });
  }, [requested, mounted]);

  if (!import.meta.env.DEV || route?.probe !== 'uiLanguage') return null;
  return <UiLanguageReadout saved={saved} />;
}

function UiLanguageReadout({ saved }: { saved: string | null }) {
  // Renders again on every language change.
  const { i18n } = useTranslation();
  const root = document.documentElement;
  const rows: Array<[string, string]> = [
    ['picked', i18n.language],
    ['root lang / dir', `${root.lang} / ${root.dir}`],
    ['saved choice', saved ?? '(none)'],
    ['device list', deviceLanguages().join(', ') || '(empty)'],
    ['shipped', SHIPPED_UI_LANGUAGES.join(', ')],
  ];
  return (
    <div data-testid="ui-language-readout" className="pointer-events-none fixed left-0 top-0 z-[9999] m-1 rounded bg-black/80 p-1.5 font-mono text-[10px] leading-tight text-lime-300 ring-1 ring-lime-400/40">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-2">
          <span className="text-lime-500/70">{label}</span>
          <span className="ml-auto">{value}</span>
        </div>
      ))}
    </div>
  );
}
