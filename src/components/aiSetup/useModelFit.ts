import { useEffect, useMemo, useRef, useState } from 'react';
import { VRAM_TIERS, groupModelsByFit, tierForVram, type VramTier } from '@/lib/localModels';
import { useVramStats } from '@/lib/useVramStats';
import { useVramClass } from '@/lib/vramClass';

/** How the catalog fits this computer, for the model choices. Sized to the detected GPU once per opening. */
export function useModelFit({ open, local }: { open: boolean; local: boolean }) {
  const vram = useVramStats('', { enabled: open && local });
  const vramClass = useVramClass({ enabled: open && local });
  const [tier, setTier] = useState<VramTier>('tier8');
  const tieredRef = useRef(false);

  useEffect(() => {
    if (!open) { tieredRef.current = false; return; }
    if (tieredRef.current) return;
    const total = vram.status === 'online' ? vram.gpus[0]?.totalMB : null;
    if (total) { setTier(tierForVram(total)); tieredRef.current = true; }
  }, [open, vram]);

  const groups = useMemo(() => groupModelsByFit(tier), [tier]);
  return {
    groups,
    vramClass,
    gpu: vram.status === 'online' ? vram.gpus[0] : undefined,
    tierLabel: VRAM_TIERS.find((t) => t.value === tier)?.label,
  };
}

export type ModelFit = ReturnType<typeof useModelFit>;
