import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { AiModelPicker } from '@/components/aiSetup/AiModelPicker';
import { AiModelStatus } from '@/components/aiSetup/AiModelStatus';
import { AiWaitChoice, type AiWait } from '@/components/aiSetup/AiWaitChoice';
import { useAiSetupOpening } from '@/components/aiSetup/useAiSetupNotices';
import { useModelFit } from '@/components/aiSetup/useModelFit';
import { SemanticModelLine } from '@/components/setup/SemanticModelLine';
import { SetupWindow, type SetupStep } from '@/components/setup/SetupWindow';
import emberwatchCover from '@/components/setup/emberwatchCover.webp';
import { useSemanticModelChoice } from '@/components/setup/useSemanticModelChoice';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/ui/typography';
import { useSettings } from '@/contexts/SettingsContext';
import { DEMO_AI_ENABLED } from '@/lib/featureFlags';
import { closeAiSetup, currentModelReturnStage, isAiSetupStopped, replaceAiSetupDownload, useAiSetup } from '@/lib/aiSetup/aiSetupStore';
import type { SetupStart } from '@/lib/firstTimeFlow';
import { sendFunnelStep } from '@/lib/funnel';
import { isDesktop } from '@/lib/imageGen/desktop';
import type { LocalModelInfo } from '@/lib/localModels';
import { FALLBACK_TEXT_PRESET_ID } from '@/lib/textEndpointPresets';
import type { AiMode } from '@/lib/useAiReachable';

type StepName = 'model' | 'wait' | 'world';

/** What the player answered so far. Back keeps all of it. */
interface Answers {
  /** They chose no model yet, so they play on the Demo AI. */
  later: boolean;
  wait: AiWait | null;
}

/** DEV: opens setup on one step with these answers, on any build. */
export interface SetupSample extends Answers {
  step: StepName;
}

interface FirstRunStepProps {
  open: boolean;
  /** `ai` starts with the choice of a model; `world` shows the world step alone. */
  start: SetupStart;
  /** Which AI is active. Any AI but the Built-In Engine ends the AI steps. */
  mode: AiMode;
  /** False when the player deleted Emberwatch: the last step then offers Browse Worlds alone. */
  canPlay: boolean;
  onPlay: () => void;
  onBrowse: () => void;
  sample?: SetupSample;
}

/**
 * First-time setup: on the desktop app a model, how to spend its download, then the world; elsewhere the world alone.
 * With no Demo AI there is nothing to choose for the download, so that step is left out.
 * It changes the active AI only when the player leaves the last step. An earlier way out changes nothing, and a
 * running download goes on in the notifications.
 */
export function FirstRunStep({ open, start, mode, canPlay, onPlay, onBrowse, sample }: FirstRunStepProps) {
  const { t } = useTranslation('game');
  const { playOnDemoAI, selectTextEndpointPreset } = useSettings();
  const [current, setCurrent] = useState<StepName>(sample?.step ?? 'model');
  const [{ later, wait: picks }, setAnswers] = useState<Answers>(sample ?? { later: false, wait: null });
  const wait: AiWait | null = DEMO_AI_ENABLED ? picks : 'wait';
  const [chosen, setChosen] = useState<LocalModelInfo | null>(null);
  const setup = useAiSetup();
  const { phase, picked } = setup;

  // The player took another AI during setup, such as Formamorph AI. Leaving setup changes it too, once closed.
  const [tookOtherAi, setTookOtherAi] = useState(false);
  if (open && start === 'ai' && mode !== 'local' && !sample && !tookOtherAi) setTookOtherAi(true);
  const withAi = sample !== undefined || (start === 'ai' && !tookOtherAi);
  const step: StepName = withAi ? current : 'world';

  // Setup hides while another window shows. Only the first opening clears an old failure.
  const [entered, setEntered] = useState(false);
  if (open && withAi && !entered) setEntered(true);
  useAiSetupOpening(entered);
  const fit = useModelFit({ open: open && withAi, local: true });
  const semanticShown = open && step === 'world';
  const semanticModel = useSemanticModelChoice(semanticShown, 'semantic_setup');
  // A line that was on here and is off when setup closes: the player turned the model off.
  const [semanticWasOn, setSemanticWasOn] = useState(false);
  if (semanticShown && semanticModel?.on && !semanticWasOn) setSemanticWasOn(true);

  // The build picks the source, so a desktop setup that shows the world alone still counts as desktop.
  const source = isDesktop() ? 'desktop_setup' : 'web_setup';
  useEffect(() => { if (open) sendFunnelStep(`${source}_shown`); }, [open, source]);

  const started = picked !== null && (phase !== 'choose' || isAiSetupStopped(setup));
  const ready = started && phase === 'ready';
  const model = chosen ?? (started ? picked : fit.groups.recommended);
  const continues = started && picked.id === model?.id;

  const next = () => {
    if (!model) return;
    if (!continues) {
      sendFunnelStep('desktop_setup_download');
      void replaceAiSetupDownload(model);
    }
    setAnswers((answers) => ({ ...answers, later: false }));
    setCurrent(DEMO_AI_ENABLED ? 'wait' : 'world');
  };
  const skip = () => {
    sendFunnelStep('desktop_setup_later');
    setAnswers((answers) => ({ ...answers, later: true }));
    setCurrent('world');
  };
  /** Leaves step 2. Its answer counts here, not on each pick. */
  const toWorld = () => {
    if (!ready && picks !== null) sendFunnelStep(picks === 'demoAI' ? 'desktop_setup_demo_now' : 'desktop_setup_wait');
    setCurrent('world');
  };
  /** Leaves setup. Only the last step puts the answers into effect. */
  const leave = (by: 'play' | 'browse') => {
    sendFunnelStep(`${source}_${by}`);
    if (semanticWasOn && !semanticModel?.on) sendFunnelStep('semantic_setup_turned_off');
    if (withAi && step === 'world') {
      if (later) selectTextEndpointPreset(FALLBACK_TEXT_PRESET_ID);
      else if (wait === 'demoAI' && picked && !ready) playOnDemoAI(picked, currentModelReturnStage());
    }
    closeAiSetup();
    (by === 'play' ? onPlay : onBrowse)();
  };

  const modelStep = (): SetupStep => ({
    title: t(($) => $.game.setup.ai.modelTitle),
    line: t(($) => $.game.setup.ai.modelLine),
    focus: '85% 30%',
    panel: model && <AiModelPicker fit={fit} value={model} onChange={setChosen} />,
    footer: (
      <>
        {!started && <Button variant="outline" onClick={skip}>{t(($) => $.game.aiSetupGate.later)}</Button>}
        <Button onClick={next}>{continues ? t(($) => $.game.aiSetupGate.continue) : t(($) => $.game.aiSetupGate.download)}</Button>
      </>
    ),
  });

  const waitStep = (): SetupStep => ({
    title: ready ? t(($) => $.game.setup.ai.readyTitle) : t(($) => $.game.setup.ai.waitTitle),
    line: ready ? t(($) => $.game.setup.ai.readyLine) : t(($) => $.game.setup.ai.waitLine),
    focus: '60% 20%',
    panel: (
      <div className="space-y-4">
        <AiModelStatus />
        {!ready && <AiWaitChoice value={wait} onChange={(value) => setAnswers((answers) => ({ ...answers, wait: value }))} />}
      </div>
    ),
    footer: (
      <Button disabled={!ready && wait === null} onClick={toWorld}>{t(($) => $.game.aiSetupGate.continue)}</Button>
    ),
  });

  const aiLine = later ? DEMO_AI_ENABLED && (
    <div className="space-y-1">
      <p className="text-label font-medium">{t(($) => $.game.setup.ai.demoAi)}</p>
      <Hint><Trans t={t} i18nKey={($) => $.game.setup.ai.demoAiHint} components={{ strong: <strong /> }} /></Hint>
    </div>
  ) : (
    <div className="space-y-2">
      <AiModelStatus />
      {!ready && <Hint>{wait === 'wait' ? t(($) => $.game.aiSetupGate.waitForModelHint) : t(($) => $.game.setup.ai.demoAiUntilReady)}</Hint>}
    </div>
  );

  const worldStep = (): SetupStep => ({
    title: canPlay ? t(($) => $.game.firstRun.title) : t(($) => $.game.firstRun.browseOnlyTitle),
    line: canPlay ? t(($) => $.game.firstRun.canPlay) : t(($) => $.game.firstRun.browseOnly),
    focus: withAi ? '40% 30%' : '56% 30%',
    largeTitle: canPlay,
    panel: withAi ? (
      <div className="space-y-4">
        {aiLine}
        {semanticModel && <div className="border-t pt-4"><SemanticModelLine {...semanticModel} /></div>}
      </div>
    ) : semanticModel && <SemanticModelLine {...semanticModel} />,
    footer: (
      <>
        <Button variant="outline" onClick={() => leave('browse')}>{t(($) => $.game.firstRun.browse)}</Button>
        {canPlay && (
          <Button disabled={withAi && !later && wait === 'wait' && !ready} onClick={() => leave('play')}>
            {t(($) => $.game.firstRun.play)}
          </Button>
        )}
      </>
    ),
  });

  const steps: StepName[] = DEMO_AI_ENABLED ? ['model', 'wait', 'world'] : ['model', 'world'];

  return (
    <SetupWindow
      open={open}
      surface="firstRun"
      onDismiss={() => leave('browse')}
      image={emberwatchCover}
      number={withAi ? steps.indexOf(step) + 1 : 1}
      count={withAi ? steps.length : 1}
      onBack={step === 'model' ? undefined : () => setCurrent(step === 'world' && !later && DEMO_AI_ENABLED ? 'wait' : 'model')}
      step={{ model: modelStep, wait: waitStep, world: worldStep }[step]()}
    />
  );
}
