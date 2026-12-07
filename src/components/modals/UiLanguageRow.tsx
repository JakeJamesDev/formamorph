import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Row } from '@/components/SettingsRows';
import { Badge } from '@/components/ui/badge';
import { Meta } from '@/components/ui/typography';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { rowCopy } from '@/components/modals/settingsRowCopy';
import { SHIPPED_UI_LANGUAGES } from '@/i18n/app';
import { languageOwnName, languageSummaryOf } from '@/i18n/languageSummary';
import { readSavedUiLanguage, setUiLanguage } from '@/i18n/uiLanguage';
import { useMountedRef } from '@/lib/useMountedRef';

// Not a language tag, so it never collides with a shipped language. The literal type passes the literal guard.
type DeviceChoice = 'device';
const deviceChoice: DeviceChoice = 'device';

/** A share as a whole percent, rounded down so an unfinished language never reads 100; the nudge keeps 0.29 at 29. */
const wholePercent = (share: number) => Math.floor(share * 100 + 1e-9);

function LanguageState({ tag }: { tag: string }) {
  const { t } = useTranslation('settings');
  const summary = languageSummaryOf(tag);
  if (!summary) return null;
  return (
    <span className="ml-auto flex shrink-0 items-center gap-2 pl-4">
      {summary.draft && <Badge variant="outline" className="whitespace-nowrap">{t(($) => $.settings.displaySettingsSection.uiLanguage.draft)}</Badge>}
      <Meta className="whitespace-nowrap tabular-nums">
        {t(($) => $.settings.displaySettingsSection.uiLanguage.reviewedShare, { percent: wholePercent(summary.reviewedShare) })}
      </Meta>
    </span>
  );
}

/** The UI Language picker, shown once the build ships a language besides English. */
export function UiLanguageRow() {
  const { t } = useTranslation('settings');
  const mounted = useMountedRef();
  const [saved, setSaved] = useState(readSavedUiLanguage);
  const shipped = SHIPPED_UI_LANGUAGES;
  if (shipped.length < 2) return null;

  const choose = (value: string) => {
    const tag = value === deviceChoice ? null : value;
    setSaved(tag);
    void setUiLanguage(tag, shipped).then(() => {
      if (mounted.current) setSaved(readSavedUiLanguage());
    });
  };

  return (
    <Row htmlFor="uiLanguage" {...rowCopy('uiLanguage')}>
      <Select value={saved && shipped.includes(saved) ? saved : deviceChoice} onValueChange={choose}>
        <SelectTrigger id="uiLanguage" className="w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={deviceChoice}>{t(($) => $.settings.displaySettingsSection.uiLanguage.device)}</SelectItem>
          {shipped.map((tag) => (
            <SelectItem key={tag} value={tag} aside={<LanguageState tag={tag} />}>
              <span lang={tag}>{languageOwnName(tag)}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Row>
  );
}
