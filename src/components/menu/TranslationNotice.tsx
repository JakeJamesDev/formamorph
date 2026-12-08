import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Languages } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSettings } from '@/contexts/SettingsContext';
import { ENGLISH } from '@/i18n/instance';
import { languageEnglishName, languageOwnName, languageSummaryOf, wholePercent } from '@/i18n/languageSummary';
import { getDevRoute, useDevRoute } from '@/lib/devRouter';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useModalOpen } from '@/lib/useModalOpen';
import { useMenuCornerSlot } from '@/lib/menuCornerSlot';
import { useTutorialNoteWaiting } from '@/lib/tutorials';

/** The languages whose notice this device dismissed, as a JSON array of tags. Outside settings and every export. */
export const TRANSLATION_NOTICE_DISMISSED_KEY = 'FORMAMORPH_translationNoticeDismissed';

/** A language whose reviewed share is below this gets the notice. */
const TRANSLATION_NOTICE_THRESHOLD = 0.5;

// Dismissals this page made, kept when storage refuses the write.
const dismissedThisPage = new Set<string>();

function storedDismissals(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(TRANSLATION_NOTICE_DISMISSED_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((tag): tag is string => typeof tag === 'string') : [];
  } catch {
    return [];
  }
}

const isDismissed = (tag: string) => dismissedThisPage.has(tag) || storedDismissals().includes(tag);

function recordDismissal(tag: string): void {
  dismissedThisPage.add(tag);
  // The dev route's card leaves the device's record alone.
  if (import.meta.env.DEV && getDevRoute()?.modal === 'translationNotice') return;
  try {
    localStorage.setItem(TRANSLATION_NOTICE_DISMISSED_KEY, JSON.stringify([...new Set([...storedDismissals(), tag])]));
  } catch {
    // Storage refused: the page's own record keeps the card closed until the page closes.
  }
}

/** Forgets this page's dismissals, as a new page load would. */
export function resetTranslationNoticeForTests(): void {
  dismissedThisPage.clear();
}

/** Whether an AI Language value already names a language, by its English or its own name. */
function aiLanguageNames(aiLanguage: string, tag: string): boolean {
  const value = aiLanguage.trim().toLocaleLowerCase();
  return [languageEnglishName(tag), languageOwnName(tag)].some((name) => !!name && name.toLocaleLowerCase() === value);
}

/** A notice the main menu owes: the UI Language and its reviewed share. */
export interface DueTranslationNotice {
  language: string;
  reviewedShare: number;
  dismiss: () => void;
}

/** The notice due for the live UI Language: not English, reviewed under the threshold, and not dismissed here. */
export function useDueTranslationNotice(): DueTranslationNotice | null {
  const { i18n } = useTranslation();
  const devRoute = useDevRoute();
  const [, rerenderAfterDismissal] = useState(0);
  const dismiss = (tag: string) => {
    recordDismissal(tag);
    rerenderAfterDismissal((n) => n + 1);
  };

  if (import.meta.env.DEV && devRoute?.modal === 'translationNotice') {
    // eslint-disable-next-line i18next/no-literal-string -- a language tag
    const language = devRoute.tab ?? 'ru';
    if (dismissedThisPage.has(language)) return null;
    return { language, reviewedShare: languageSummaryOf(language)?.reviewedShare ?? 0.12, dismiss: () => dismiss(language) };
  }

  const language = i18n.language;
  if (!language || language.split('-')[0] === ENGLISH) return null;
  const summary = languageSummaryOf(language);
  if (!summary || summary.reviewedShare >= TRANSLATION_NOTICE_THRESHOLD || isDismissed(language)) return null;
  return { language, reviewedShare: summary.reviewedShare, dismiss: () => dismiss(language) };
}

interface TranslationNoticeProps {
  notice: DueTranslationNotice;
  /** The AI Language setting's current value. */
  aiLanguage: string;
  /** Sets AI Language to the given value. */
  onUseForStory: (aiLanguage: string) => void;
  onOpenCorrections: () => void;
  onOpenAppLanguage: () => void;
}

/** The card's place in a positioned box: bottom-right, `w-80`, never wider than the box. */
export const TRANSLATION_NOTICE_PLACEMENT = 'absolute bottom-4 right-4 w-80 max-w-[calc(100%-2rem)]';

const LINK ='h-auto p-0 text-foreground underline decoration-muted-foreground underline-offset-[3px]';

/** The card that tells a player their UI Language is a new translation. Its host places it. */
export function TranslationNotice({ notice, aiLanguage, onUseForStory, onOpenCorrections, onOpenAppLanguage }: TranslationNoticeProps) {
  const { t } = useTranslation(['game', 'shared']);
  // eslint-disable-next-line i18next/no-literal-string -- media query
  const touch = useMediaQuery('(pointer: coarse)');
  const { language, reviewedShare, dismiss } = notice;
  const ownName = languageOwnName(language);
  const englishName = languageEnglishName(language);
  const values = { menuItem: t(($) => $.shared.corrections.pick.menuItem), language: ownName };
  const contribute = touch
    ? <Trans t={t} i18nKey={($) => $.game.translationNotice.contributeTouch} values={values} components={{ strong: <strong /> }} />
    : <Trans t={t} i18nKey={($) => $.game.translationNotice.contribute} values={values} components={{ strong: <strong /> }} />;

  return (
    <div
      role="region"
      aria-label={t(($) => $.game.translationNotice.region)}
      className="space-y-3 rounded-lg border bg-card p-4 shadow-lg"
    >
      <div className="flex items-start gap-3">
        <Languages className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0 space-y-2">
          <p className="text-label font-medium">{t(($) => $.game.translationNotice.title, { language: ownName })}</p>
          <p className="text-helper text-muted-foreground">
            {t(($) => $.game.translationNotice.body, { percent: wholePercent(reviewedShare) })}
          </p>
          <p className="text-helper text-muted-foreground">{contribute}</p>
        </div>
      </div>
      {englishName && !aiLanguageNames(aiLanguage, language) && (
        <Button variant="outline" size="sm" className="h-auto min-h-9 w-full whitespace-normal py-1.5" onClick={() => onUseForStory(englishName)}>
          {t(($) => $.game.translationNotice.useForStory)}
        </Button>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Button variant="link" size="sm" className={LINK} onClick={onOpenCorrections}>
          {t(($) => $.game.translationNotice.corrections)}
        </Button>
        <Button variant="link" size="sm" className={LINK} onClick={onOpenAppLanguage}>
          {t(($) => $.game.translationNotice.appLanguage)}
        </Button>
        <Button variant="ghost" size="sm" className="ml-auto" onClick={dismiss}>
          {t(($) => $.game.translationNotice.dismiss)}
        </Button>
      </div>
    </div>
  );
}

type HostProps = Pick<TranslationNoticeProps, 'onOpenCorrections' | 'onOpenAppLanguage'> & { notice: DueTranslationNotice | null; held: boolean };

/**
 * Shows a due notice in the main menu's corner slot, above its bottom controls and outside its layout. It waits
 * for the startup steps, any open modal dialog, and any tutorial note that is due or on screen.
 */
export function TranslationNoticeHost({ notice, held, ...actions }: HostProps) {
  const modalOpen = useModalOpen();
  const tutorialWaiting = useTutorialNoteWaiting();
  const slot = useMenuCornerSlot();
  const { language: aiLanguage, setLanguage: setAiLanguage } = useSettings();
  if (!notice || !slot || held || modalOpen || tutorialWaiting) return null;
  return createPortal(
    <div className={`${TRANSLATION_NOTICE_PLACEMENT} z-20`}>
      <TranslationNotice notice={notice} aiLanguage={aiLanguage} onUseForStory={setAiLanguage} {...actions} />
    </div>,
    slot,
  );
}
