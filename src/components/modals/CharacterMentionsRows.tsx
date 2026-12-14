import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckRow, HeldLine, RetryLink, Row, OptionSwitcher } from '@/components/SettingsRows';
import { HeldError } from '@/components/downloads/DownloadRow';
import { ModelDownloadBar, toMegabytes } from '@/components/formaquestion/ModelDownloadBar';
import { Hint, Meta } from '@/components/ui/typography';
import { settingsCopy, settingsNotes, settingsOptions, type SettingOptionCopy } from '@/components/modals/settingsCopy';
import { optionRowCopy, rowCopy } from '@/components/modals/settingsRowCopy';
import type { CharacterMentionsModel } from '@/contexts/settingsDefaults';
import { isEnglishLanguage } from '@/lib/languages';
import { characterMentions, useCharacterMentionsState } from '@/lib/coref/characterMentionsApp';
import { usePlannedDownloadSize } from '@/lib/coref/usePlannedDownloadSize';
import { useMentionsErrorText } from '@/lib/coref/useMentionsErrorText';
import { useContributeAccess } from '@/lib/coref/useContributeAccess';
import { contributesNow } from '@/lib/coref/correctionContribution';
import { markContributeAsked } from '@/lib/firstTimeFlowStore';
import type { DisplaySettingsSource } from './settingsSource';

const MODEL_OPTIONS: readonly SettingOptionCopy<CharacterMentionsModel>[] = settingsOptions().characterMentionsModel;

/**
 * The toggle's description line. The progress of the player's own download, or the error with Retry, takes its
 * place, so no row below moves. A newer version's download is quiet here.
 */
function MentionsHint({ description, live }: { description: string; live: boolean }) {
  const { t } = useTranslation('game');
  const { status, work, progress } = useCharacterMentionsState();
  const error = useMentionsErrorText();
  const [room, setRoom] = useState<HTMLElement | null>(null);
  const starting = status === 'downloading' || work === 'switch' || work === 'open';
  return (
    <div className="grid min-w-0 items-start [&>*]:col-start-1 [&>*]:row-start-1 [&>*]:min-w-0">
      <div ref={setRoom} aria-hidden className="invisible"><HeldLine reserve={[description]}>{null}</HeldLine></div>
      {live && error !== null ? (
        <div className="flex items-center gap-2 [&>*:first-child]:min-w-0">
          <HeldError text={error} room={room} />
          <RetryLink label={t(($) => $.game.characterMentionsRows.retry)} onClick={() => characterMentions().retry()} />
        </div>
      ) : live && starting ? <ModelDownloadBar progress={progress} /> : <Hint as="div">{description}</Hint>}
    </div>
  );
}

/** The Character Mentions toggle with its model's progress or error, the model choice, and Contribute Corrections
 *  (Q64), which shows only while the feature is on and the player is signed in. */
export function CharacterMentionsRows({ source, advanced }: {
  source: Pick<DisplaySettingsSource,
    | 'characterMentions' | 'setCharacterMentions' | 'characterMentionsModel' | 'setCharacterMentionsModel' | 'language'
    | 'contributeCorrections' | 'setContributeCorrections'>;
  advanced: boolean;
}) {
  const { t } = useTranslation('game');
  const { characterMentions: enabled, setCharacterMentions, characterMentionsModel: choice, setCharacterMentionsModel, language } = source;
  const contributor = useContributeAccess();
  const { access, accountId } = contributor;
  const english = isEnglishLanguage(language);
  const size = usePlannedDownloadSize(choice, !enabled && english);

  const pickModel = (next: CharacterMentionsModel) => {
    // Picking Auto again probes again (Q5).
    if (next === 'auto') characterMentions().forgetProbe();
    setCharacterMentionsModel(next);
  };

  const below = !english
    ? <Meta>{settingsNotes().characterMentionsEnglishOnly}</Meta>
    : !enabled && size !== null
      ? <Meta>{t(($) => $.game.characterMentionsRows.downloadSize, { megabytes: toMegabytes(size) })}</Meta>
      : undefined;
  const copy = rowCopy('characterMentions');
  const selected = MODEL_OPTIONS.find((o) => o.value === choice);

  return (
    <>
      <CheckRow
        htmlFor="characterMentions"
        checked={enabled && english}
        disabled={!english}
        onChange={setCharacterMentions}
        below={below}
        {...copy}
        hint={<MentionsHint description={copy.hint} live={enabled && english} />}
      />
      {advanced && english && (
        <Row top {...optionRowCopy('characterMentionsModel', selected)}>
          <div>
            <OptionSwitcher ariaLabel={settingsCopy().characterMentionsModel.label} value={choice} onChange={pickModel} options={MODEL_OPTIONS} />
            {/* Every help line stacked in one cell, so switching options never reflows the row. */}
            <div className="grid mt-2">
              {MODEL_OPTIONS.map((o) => (
                <p key={o.value} className={`col-start-1 row-start-1 text-helper text-muted-foreground${o.value === choice ? '' : ' invisible'}`}>
                  {o.help}
                </p>
              ))}
            </div>
          </div>
        </Row>
      )}
      {enabled && english && access !== 'signedOut' && (
        <CheckRow
          htmlFor="contributeCorrections"
          checked={contributesNow(source.contributeCorrections, contributor)}
          disabled={access !== 'ready'}
          onChange={(on) => {
            // A change here answers the ask-once question (Q69).
            if (accountId !== null) markContributeAsked(accountId);
            source.setContributeCorrections(on ? accountId : null);
          }}
          below={access === 'unattested' ? <Meta>{settingsNotes().contributeAgeGate}</Meta> : undefined}
          {...rowCopy('contributeCorrections')}
        />
      )}
    </>
  );
}
