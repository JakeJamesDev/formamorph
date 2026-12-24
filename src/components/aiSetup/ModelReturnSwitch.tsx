import { useEffect } from 'react';
import { flushSync } from 'react-dom';
import { toast } from 'react-toastify';
import { Meta } from '@/components/ui/typography';
import { useSettings } from '@/contexts/SettingsContext';
import { i18n } from '@/i18n/instance';
import { endAiSetupHandoff } from '@/lib/aiSetup/aiSetupStore';
import { getModelReturn, useModelReturn } from '@/lib/aiSetup/modelReturn';
import { LOCAL_MODELS } from '@/lib/localModels';
import { BUILTIN_ENGINE_PRESET_ID, DEFAULT_TEXT_PRESET_ID } from '@/lib/textEndpointPresets';
import { turnActivity, turnWork } from '@/lib/turnActivity';
import { useLocalLlmStatus } from '@/lib/useLocalLlmStatus';
import { useStableCallback } from '@/lib/useStableCallback';
import { SWITCHED_TOAST } from './useAiSetupNotices';

function showSwitched(modelId: string | null) {
  const name = LOCAL_MODELS.find((m) => m.fileName === modelId)?.name ?? modelId;
  toast(
    <div>
      <div>{i18n.t(($) => $.game.aiSetupGate.modelReady)}</div>
      <Meta as="div">
        {name != null ? i18n.t(($) => $.game.aiSetupGate.switchedNamed, { name }) : i18n.t(($) => $.game.aiSetupGate.switchedUnnamed)}
      </Meta>
    </div>,
    { toastId: SWITCHED_TOAST, autoClose: false },
  );
}

/**
 * Returns a player who waits on the Demo AI to the Built-In Engine once it is ready. The switch happens between
 * turns: never while a turn, its background passes or a scene image still runs. Mount it once; it renders nothing.
 */
export function ModelReturnSwitch() {
  const { activeTextEndpointPresetId, selectTextEndpointPreset } = useSettings();
  const engine = useLocalLlmStatus();
  const waiting = useModelReturn() !== null;
  const armed = waiting && engine.status === 'ready' && activeTextEndpointPresetId === DEFAULT_TEXT_PRESET_ID;

  const switchIfFree = useStableCallback(() => {
    if (!armed || !getModelReturn() || turnActivity.get() || turnWork.get()) return;
    endAiSetupHandoff();
    // Committed at once, so no click can start a turn on the Demo AI in between.
    flushSync(() => selectTextEndpointPreset(BUILTIN_ENGINE_PRESET_ID));
    showSwitched(engine.modelId);
  });

  useEffect(() => {
    if (!armed) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A turn's end queues its passes and scene image in microtasks, so the check runs after them.
    const check = () => {
      clearTimeout(timer);
      timer = setTimeout(switchIfFree, 0);
    };
    check();
    const stops = [turnActivity.subscribe(check), turnWork.subscribe(check)];
    return () => {
      clearTimeout(timer);
      stops.forEach((stop) => stop());
    };
  }, [armed, switchIfFree]);

  return null;
}
