import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Sparkles } from 'lucide-react';
import { downloadCopy } from '@/components/downloads/downloadCopy';
import { TRANSLATION_NOTICE_PLACEMENT } from '@/components/menu/TranslationNotice';
import { SemanticModelStatus } from '@/components/setup/SemanticModelStatus';
import { useSemanticModelChoice, type SemanticModelChoice } from '@/components/setup/useSemanticModelChoice';
import { Button } from '@/components/ui/button';
import { useSettings } from '@/contexts/SettingsContext';
import { formatList } from '@/i18n/formatLocale';
import { useDevRoute } from '@/lib/devRouter';
import { downloads } from '@/lib/downloads/downloadsApp';
import { embeddingModelNeeds, needsEmbeddingModel } from '@/lib/embeddingModelNeeds';
import { semanticNoticeDue } from '@/lib/firstTimeFlow';
import { isSemanticModelTold } from '@/lib/firstTimeFlowStore';
import { sendFunnelStep } from '@/lib/funnel';
import { useMenuCornerSlot } from '@/lib/menuCornerSlot';
import { useTutorialNoteWaiting } from '@/lib/tutorials';
import { useClickGuard } from '@/lib/useClickGuard';
import { useModalOpen } from '@/lib/useModalOpen';

interface SemanticModelNoticeProps extends Pick<SemanticModelChoice, 'item' | 'on' | 'retry'> {
  onTurnOff: () => void;
  onKeep: () => void;
}

/** The card that tells an existing player about the Semantic Model and its download. Its host places it. */
export function SemanticModelNotice({ item, on, retry, onTurnOff, onKeep }: SemanticModelNoticeProps) {
  const { t } = useTranslation('game');
  const guard = useClickGuard();
  const { name, size } = downloadCopy(item.id);
  return (
    <div role="region" aria-label={name} className="space-y-3 rounded-lg border bg-card p-4 shadow-lg" onClickCapture={guard}>
      <div className="flex items-start gap-3">
        <Sparkles className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0 space-y-2">
          <p className="text-label font-medium">{t(($) => $.game.semanticModelNotice.title)}</p>
          <p className="text-helper text-muted-foreground">
            {t(($) => $.game.semanticModelNotice.body, { size: size(item.size?.bytes ?? 0) })}
          </p>
          <p className="text-helper text-muted-foreground">
            <Trans
              t={t}
              i18nKey={($) => $.game.semanticModelNotice.turnsOff}
              values={{ settings: formatList(item.usedBy, 'conjunction') }}
              components={{ strong: <strong /> }}
            />
          </p>
        </div>
      </div>
      {/* The card grows upward, so a failure moves none of its buttons. */}
      <SemanticModelStatus item={item} on={on} retry={retry} fitted />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onTurnOff}>{t(($) => $.game.semanticModelNotice.turnOff)}</Button>
        <Button size="sm" onClick={onKeep}>{t(($) => $.game.semanticModelNotice.keep)}</Button>
      </div>
    </div>
  );
}

/** `unknown` until the device is read. `owed`: it waits for its turn. `open` also while a dialog hides it. */
export type SemanticNoticeState = 'unknown' | 'none' | 'owed' | 'open';

interface HostProps {
  introSeenAtLaunch: boolean;
  /** The main menu is in front. Leaving it closes an open notice for good. */
  menuShowing: boolean;
  /** A startup step is on, which hides an open notice too. */
  held: boolean;
  /** Another card goes first. An open notice stays. */
  queued: boolean;
  onStateChange: (state: SemanticNoticeState) => void;
}

/**
 * Tells an existing player once that the Semantic Model is on, in the main menu's corner slot. The download
 * starts when the notice shows. Turning the model off closes it, from Turn Off, Downloads or Settings.
 */
export function SemanticModelNoticeHost({ introSeenAtLaunch, menuShowing, held, queued, onStateChange }: HostProps) {
  const settings = useSettings();
  const devRoute = useDevRoute();
  const dev = import.meta.env.DEV && devRoute?.modal === 'semanticModelNotice';
  const modalOpen = useModalOpen();
  const tutorialWaiting = useTutorialNoteWaiting();
  const slot = useMenuCornerSlot();
  const [step, setStep] = useState<'waiting' | 'open' | 'kept' | 'turnedOff'>('waiting');
  const [deviceRead, setDeviceRead] = useState(false);

  const hidden = held || modalOpen || tutorialWaiting || !slot;
  const choice = useSemanticModelChoice(step === 'open' && !hidden, 'semantic_notice');
  const needed = dev ? !!choice?.on : needsEmbeddingModel(embeddingModelNeeds(settings));
  const due = step === 'waiting' && (dev ? needed : semanticNoticeDue({
    introSeenAtLaunch, told: isSemanticModelTold(), needed, phase: deviceRead && choice ? choice.item.phase : null,
  }));
  const unknown = due === null;

  useEffect(() => {
    if (!unknown) return;
    let live = true;
    void downloads().look('semanticModel').then(() => { if (live) setDeviceRead(true); });
    return () => { live = false; };
  }, [unknown]);

  if (due && !hidden && !queued) setStep('open');
  // Leaving the menu keeps the model.
  if (step === 'open' && !needed) setStep('turnedOff');
  else if (step === 'open' && !menuShowing) setStep('kept');

  useEffect(() => {
    if (step === 'open') sendFunnelStep('semantic_notice_shown');
    else if (step === 'kept') sendFunnelStep('semantic_notice_kept');
    else if (step === 'turnedOff') sendFunnelStep('semantic_notice_turned_off');
  }, [step]);

  const state: SemanticNoticeState = step === 'open' ? 'open' : unknown ? 'unknown' : due ? 'owed' : 'none';
  useLayoutEffect(() => { onStateChange(state); }, [state, onStateChange]);

  if (step !== 'open' || hidden || !choice || !slot) return null;
  return createPortal(
    <div className={`${TRANSLATION_NOTICE_PLACEMENT} z-20`}>
      <SemanticModelNotice {...choice} onKeep={() => setStep('kept')} onTurnOff={() => { choice.setOn(false); setStep('turnedOff'); }} />
    </div>,
    slot,
  );
}
