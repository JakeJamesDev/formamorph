import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { formatList } from '@/i18n/formatLocale';
import { Progress } from '@/components/ui/progress';
import IndeterminateProgress from '@/components/ui/indeterminate-progress';
import { fmtGB, type VramStats } from '@/lib/useVramStats';
import VramReadout from '@/components/game/VramReadout';
import type { EngineDeviceOrigin, LocalLlmState } from '@/lib/imageGen/desktop';

/** The engine's GPU backend by name; an unknown one shows as the engine reports it. */
function backendLabel(t: TFunction<'game'>, backend: string): string {
  switch (backend) {
    case 'cuda': return 'CUDA';
    case 'vulkan': return 'Vulkan';
    case 'metal': return t(($) => $.game.localModelStatus.backendMetal);
    case 'cpu': return t(($) => $.game.localModelStatus.backendCpu);
    default: return backend;
  }
}

/** Where the engine's pinned device came from, in the player's terms. */
function deviceOriginLabel(t: TFunction<'game'>, origin: EngineDeviceOrigin): string {
  switch (origin) {
    case 'auto': return t(($) => $.game.localModelStatus.originAuto);
    case 'manual': return t(($) => $.game.localModelStatus.originChosen);
    case 'fallback-auto': return t(($) => $.game.localModelStatus.originFallbackAuto);
  }
}

/**
 * The local engine's status as a short colored line ("Engine: ready, model.gguf"), with a progress bar
 * under it while a model reads in. Shared by the endpoint panel and the model-manager popup so the two
 * never drift.
 */
export function EngineStatusLine({ engine, className }: { engine: LocalLlmState; className?: string }) {
  const { t } = useTranslation('game');
  const loading = engine.status === 'loading';
  const model = engine.modelId ?? '';
  return (
    <div className={className}>
      <div className="text-meta text-muted-foreground">
        {engine.status === 'ready'
          ? <Trans t={t} i18nKey={($) => $.game.localModelStatus.engineReady} values={{ model }} components={{ status: <span className="text-success" /> }} />
          : loading ? (engine.loadProgress != null
            ? <Trans t={t} i18nKey={($) => $.game.localModelStatus.engineLoadingPercent} values={{ model, percent: engine.loadProgress }} components={{ status: <span className="text-warning" /> }} />
            : <Trans t={t} i18nKey={($) => $.game.localModelStatus.engineLoading} values={{ model }} components={{ status: <span className="text-warning" /> }} />)
          : engine.status === 'error'
          ? <Trans t={t} i18nKey={($) => $.game.localModelStatus.engineError} values={{ error: engine.error ?? '' }} components={{ status: <span className="text-destructive" /> }} />
          : t(($) => $.game.localModelStatus.engineNoModel)}
      </div>
      {/* A large model reads in over the better part of a minute. The bar is indeterminate until the engine
          reports its first percentage, so the wait never looks like nothing is happening. */}
      {loading && (
        <div className="mt-1">
          {engine.loadProgress == null
            ? <IndeterminateProgress />
            : <Progress value={engine.loadProgress} className="h-1" />}
        </div>
      )}
    </div>
  );
}

/**
 * The backend and device llama.cpp actually chose, plus the VRAM it sized the load against. Sits directly
 * under the nvidia-smi bars: a load that falls back to the CPU or to an iGPU over Vulkan then reads as a
 * visible mismatch with the card listed above it, instead of as an unexplained out-of-VRAM error.
 * Renders nothing until a backend has been selected.
 */
export function EngineDeviceLine({ engine }: { engine: LocalLlmState }) {
  const { t } = useTranslation('game');
  if (!engine.gpuBackend) return null;
  const onCpu = engine.gpuBackend === 'cpu';
  const devices = engine.gpuDeviceNames?.length ? formatList(engine.gpuDeviceNames, 'unit') : null;
  // Only set when a device was actually pinned, so a single-GPU machine says nothing extra.
  const origin = engine.gpuDeviceOrigin ? deviceOriginLabel(t, engine.gpuDeviceOrigin) : null;
  return (
    <div className="mt-3 border-t border-border pt-2 text-meta text-muted-foreground">
      <span className="font-semibold">{t(($) => $.game.localModelStatus.engineDevice)}</span>
      <span className={onCpu ? 'text-warning' : undefined}>
        {backendLabel(t, engine.gpuBackend)}
      </span>
      {devices && t(($) => $.game.localModelStatus.deviceNames, { devices })}
      {origin && t(($) => $.game.localModelStatus.deviceOrigin, { origin })}
      {engine.deviceVramTotalMB != null
        && t(($) => $.game.localModelStatus.vramFreeAtLoad, { free: fmtGB(engine.deviceVramFreeMB), total: fmtGB(engine.deviceVramTotalMB) })}
    </div>
  );
}

/**
 * GPU memory box (label + VRAM bars, and the engine's own device when one is passed). Presentational — the
 * caller owns the `useVramStats` poll so there's never a double poll. Shared by the endpoint panel and the
 * model-manager popup.
 */
export function GpuMemoryBox({
  stats,
  className,
  ownUsedMB = null,
  ownEstimated = false,
  engine,
}: {
  stats: VramStats;
  className?: string;
  ownUsedMB?: number | null;
  ownEstimated?: boolean;
  engine?: LocalLlmState;
}) {
  const { t } = useTranslation('game');
  return (
    <div className={`rounded-md border border-border p-3 ${className ?? ''}`}>
      <div className="mb-2 text-meta font-semibold text-muted-foreground">{t(($) => $.game.localModelStatus.gpuMemory)}</div>
      <VramReadout stats={stats} ownUsedMB={ownUsedMB} ownEstimated={ownEstimated} />
      {engine && <EngineDeviceLine engine={engine} />}
    </div>
  );
}
