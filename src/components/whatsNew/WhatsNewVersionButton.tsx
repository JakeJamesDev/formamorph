import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { APP_VERSION } from '@/lib/version';
import { BUILD_TAG } from '@/lib/buildInfo';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { SnowText } from '@/components/seasonal/SnowText';
import { formatModelSize } from '@/lib/localModels';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { isUpdatePending } from '@/lib/updates/updateState';
import { applyLabel, useWhatsNew } from './whatsNewContext';

/** The footer version text. It opens What's New; on a build with an update bridge it also carries the
 *  "Update Available" tag, the download progress and the apply button. `onPage` is for a copy with no
 *  surface of its own, where the seasonal snow can lie behind the text. */
export function WhatsNewVersionButton({ onPage = false }: { onPage?: boolean }) {
  const { t } = useTranslation('game');
  const { openWhatsNew, checker } = useWhatsNew();
  const state = checker?.state;
  const updateReady = state ? isUpdatePending(state.phase) : false;
  // eslint-disable-next-line i18next/no-literal-string -- a version tag, not text
  const versionTag = `v${APP_VERSION}`;
  const Text = onPage ? SnowText : Fragment;

  return (
    <div className="flex flex-col items-start gap-1">
      <Tip tip={t(($) => $.game.whatsNew.whatsNew)}>
        <button
          type="button"
          onClick={openWhatsNew}
          {...targetAttribute('mainMenu', 'app-version')}
          className="group text-meta text-muted-foreground/60 select-none cursor-pointer hover:text-muted-foreground transition-colors"
        >
          <Text>
            {versionTag}{BUILD_TAG && ` · ${BUILD_TAG}`}
            {updateReady && <span className="text-info"> · {t(($) => $.game.whatsNew.updateAvailable)}</span>}
          </Text>
        </button>
      </Tip>

      {state?.phase === 'downloading' && (
        <div className="w-44 space-y-0.5">
          <Progress value={state.downloadPct ?? 0} className="h-1.5" />
          <div className="text-[10px] text-muted-foreground tabular-nums">
            <Text>
              {/* A chunked response reports no length, so the count runs up alone. */}
              {formatModelSize(state.bytesReceived ?? 0)}
              {(state.bytesTotal ?? 0) > 0 && ` / ${formatModelSize(state.bytesTotal ?? 0)} (${state.downloadPct ?? 0}%)`}
            </Text>
          </div>
        </div>
      )}

      {state?.phase === 'downloaded' && checker && (
        <Button size="sm" variant="outline" className="h-6 px-2 text-meta" onClick={checker.applyUpdate}>
          {applyLabel()}
        </Button>
      )}
    </div>
  );
}
