import { useEffect, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Hint, FieldError } from '@/components/ui/typography';
import { Row } from '@/components/SettingsRows';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { rowCopy } from './settingsRowCopy';
import { cudaErrorText, cudaPartialText, cudaProgressText, cudaRemoveWarning, cudaStepText, cudaUnsupportedReason, cudaUpdatingText, engineRuns } from '@/lib/cudaEngine';
import { formatModelSize } from '@/lib/localModels';
import { useMountedRef } from '@/lib/useMountedRef';
import type { CudaStatus, CudaSupport, LocalLlmState } from '@/lib/imageGen/desktop';

export const CUDA_EULA_URL = 'https://docs.nvidia.com/cuda/eula/index.html';
export const NVIDIA_DRIVERS_URL = 'https://www.nvidia.com/en-us/drivers/';

const LINK = 'text-primary hover:underline';

/** A link out, also as the `<ext>` tag of a catalog sentence. */
function ExternalLink({ href, children }: { href: string; children?: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>{children}</a>;
}

/** Live CUDA install status: read once on mount, then from pushed changes. Null off desktop. */
export function useCudaStatus(): CudaStatus | null {
  const [status, setStatus] = useState<CudaStatus | null>(null);
  useEffect(() => {
    const bridge = window.formamorphDesktop?.cuda;
    if (!bridge) return;
    let active = true;
    bridge.status().then((s) => { if (active) setStatus(s); }).catch(() => { /* leave the row hidden */ });
    const unsubscribe = bridge.onStatus((s) => { if (active) setStatus(s); });
    return () => { active = false; unsubscribe(); };
  }, []);
  return status;
}

function UnsupportedReason({ support }: { support: CudaSupport | null }) {
  const { t } = useTranslation('game');
  return (
    <Hint>
      {cudaUnsupportedReason(support)}
      {support && !support.supported && support.reason === 'driver-too-old' && (
        <> <ExternalLink href={NVIDIA_DRIVERS_URL}>{t(($) => $.game.cudaEngineRow.latestDriver)}</ExternalLink></>
      )}
    </Hint>
  );
}

/**
 * The Local Model panel's CUDA row, on machines whose nvidia-smi lists an NVIDIA card. Download, progress,
 * Cancel (which keeps the partials for a resume) and Remove, which asks first when the engine runs.
 * `status` comes from the panel's `useCudaStatus`.
 */
export function CudaEngineRow({ engine, status }: { engine: LocalLlmState; status: CudaStatus | null }) {
  const { t } = useTranslation(['game', 'shared']);
  const mounted = useMountedRef();
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const bridge = window.formamorphDesktop?.cuda;
  if (!status?.nvidia || !bridge) return null;

  const run = async (call: () => Promise<unknown>) => {
    setBusy(true);
    try { await call(); } catch { /* the pushed status shows the result */ } finally { if (mounted.current) setBusy(false); }
  };
  const onRemove = () => (engineRuns(engine) ? setConfirmRemove(true) : void run(bridge.remove));

  let body: ReactNode;
  if (status.state === 'unsupported') {
    body = (
      <div className="grid gap-2">
        <UnsupportedReason support={status.support} />
        {status.storedBytes > 0 && (
          <div className="flex items-center gap-3">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onRemove}>{t(($) => $.game.cudaEngineRow.remove)}</Button>
          </div>
        )}
      </div>
    );
  } else if (status.state === 'downloading') {
    const pct = status.total ? Math.round((status.received / status.total) * 100) : 0;
    body = (
      <div className="grid gap-2">
        <Progress value={status.phase === 'download' ? pct : 100} aria-label={t(($) => $.game.cudaEngineRow.downloadLabel)} />
        <div className="flex items-center justify-between gap-3">
          <Hint>
            {cudaStepText(status.phase) ?? cudaProgressText(status.received, status.total)}
          </Hint>
          {status.phase === 'download' && (
            <Button type="button" variant="outline" size="sm" onClick={() => void bridge.cancel()}>{t(($) => $.shared.buttons.cancel)}</Button>
          )}
        </div>
        {status.replacing && <Hint>{cudaUpdatingText()}</Hint>}
      </div>
    );
  } else if (status.state === 'installed') {
    body = (
      <div className="grid gap-2">
        <div className="flex items-center gap-3">
          <Hint>{t(($) => $.game.cudaEngineRow.installed)}</Hint>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onRemove}>{t(($) => $.game.cudaEngineRow.remove)}</Button>
        </div>
        {status.failedLastTime && (
          <div className="flex items-center gap-3">
            <Hint>{t(($) => $.game.cudaEngineRow.failedLastTime)}</Hint>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void run(bridge.retry)}>{t(($) => $.game.cudaEngineRow.retry)}</Button>
          </div>
        )}
        {/* A driver rollback after the install: the files stay, and the reason still shows. */}
        {status.support && !status.support.supported && <UnsupportedReason support={status.support} />}
      </div>
    );
  } else {
    const resume = status.partialBytes > 0;
    body = (
      <div className="grid gap-2">
        <div className="flex items-center gap-3">
          <Button type="button" variant="outline" disabled={busy} onClick={() => void run(bridge.install)}>
            {resume
              ? t(($) => $.game.cudaEngineRow.resumeDownload)
              : t(($) => $.game.cudaEngineRow.download, { size: formatModelSize(status.downloadBytes) })}
          </Button>
          {resume && <Hint>{cudaPartialText(status.partialBytes, status.downloadBytes)}</Hint>}
        </div>
        {status.state === 'stale' && <Hint>{cudaUpdatingText()}</Hint>}
        {status.error && <FieldError>{cudaErrorText(status.error)}</FieldError>}
      </div>
    );
  }

  // The description sits between the control and the license line, so the row's own hint slot stays empty.
  const { hint: description, ...copy } = rowCopy('localCuda');
  return (
    <Row {...copy}>
      <div className="grid gap-1">
        {body}
        <Hint>{description}</Hint>
        <Hint>
          <Trans t={t} i18nKey={($) => $.game.cudaEngineRow.license} components={{ ext: <ExternalLink href={CUDA_EULA_URL} /> }} />
        </Hint>
      </div>
      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title={t(($) => $.game.cudaEngineRow.removeTitle)}
        description={cudaRemoveWarning()}
        confirmLabel={t(($) => $.game.cudaEngineRow.remove)}
        destructive
        onConfirm={() => void run(bridge.remove)}
      />
    </Row>
  );
}
