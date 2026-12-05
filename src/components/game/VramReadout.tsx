import { fmtGB, type VramStats } from "@/lib/useVramStats";
import { Meta } from "@/components/ui/typography";
import { useTranslation } from 'react-i18next';

// Live VRAM readout shared by the Settings dialog and the TTS modal. Takes the polled
// stats as a prop so the parent owns a single useVramStats poll (no double-polling).
// `compact` (TTS modal) shows only the GPU bars and renders nothing until online.
// `ownUsedMB` (Endpoint panel) overlays Formamorph's own VRAM share on the primary GPU bar; `ownEstimated`
// marks it with a "~" when it's the engine's allocation estimate rather than a measured per-process figure.
export default function VramReadout({
  stats,
  compact = false,
  ownUsedMB = null,
  ownEstimated = false,
}: {
  stats: VramStats;
  compact?: boolean;
  ownUsedMB?: number | null;
  ownEstimated?: boolean;
}) {
  const { t } = useTranslation('game');
  if (stats.status !== "online") {
    if (compact) return null;
    const msg =
      stats.status === "connecting"
        ? t(($) => $.game.vramReadout.connecting)
        : stats.status === "no-gpu"
          ? t(($) => $.game.vramReadout.noGpu)
          : t(($) => $.game.vramReadout.helperNotRunning);
    return <Meta as="p">{msg}</Meta>;
  }

  return (
    <div className="space-y-3 text-meta">
      {stats.gpus.map((gpu, i) => {
        const usedPct =
          gpu.totalMB && gpu.usedMB != null ? (gpu.usedMB / gpu.totalMB) * 100 : 0;
        const barColor =
          usedPct >= 90 ? "bg-destructive" : usedPct >= 50 ? "bg-warning" : "bg-success";
        // Attribute our footprint to the primary GPU (the estimate is a device total we can't split).
        const ownPct =
          i === 0 && ownUsedMB != null && gpu.totalMB ? Math.min(usedPct, (ownUsedMB / gpu.totalMB) * 100) : 0;
        return (
          <div key={gpu.index ?? gpu.name} className="space-y-1">
            <div className="flex justify-between">
              <span className="truncate">{gpu.name}</span>
              <span className="text-muted-foreground whitespace-nowrap">
                {t(($) => $.game.vramReadout.usage, { used: fmtGB(gpu.usedMB), total: fmtGB(gpu.totalMB) })}
              </span>
            </div>
            <div className="relative h-2 rounded-full bg-muted/70 overflow-hidden">
              <div className={`h-full ${barColor} transition-all`} style={{ width: `${usedPct}%` }} />
              {/* No tip: the legend under the bar carries this same line, and it is on screen whenever
                  the sliver is. */}
              {ownPct > 0 && (
                <div
                  className="absolute inset-y-0 left-0 bg-primary transition-all"
                  style={{ width: `${ownPct}%` }}
                />
              )}
            </div>
            {i === 0 && ownUsedMB != null && (
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <span className="inline-block h-2 w-2 rounded-sm bg-primary" />
                <span>
                  {ownEstimated
                    ? t(($) => $.game.vramReadout.ownEstimated, { amount: fmtGB(ownUsedMB) })
                    : t(($) => $.game.vramReadout.own, { amount: fmtGB(ownUsedMB) })}
                </span>
              </div>
            )}
          </div>
        );
      })}

      {!compact && stats.processes.length > 0 && (
        <div className="space-y-0.5">
          <div className="font-semibold text-muted-foreground">{t(($) => $.game.vramReadout.processes)}</div>
          {stats.processes.map((p) => (
            <div key={p.pid ?? p.name} className="flex justify-between gap-2">
              <span className="truncate">{p.name}</span>
              <span className="text-muted-foreground whitespace-nowrap">
                {p.usedMB == null ? t(($) => $.game.vramReadout.usageUnknown) : t(($) => $.game.vramReadout.megabytes, { mb: p.usedMB })}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
