import { useCallback, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import { i18n } from '@/i18n/instance';
import { toastReadError } from '@/lib/arrivalReadNotice';
import { useMountedRef } from '@/lib/useMountedRef';
import { ArrivalReadError, loadRepair, repairAvatars, type ArrivalWorld } from '@/lib/worldArrival';

type OpeningRead = 'repair' | 'sync';

/**
 * Reports a failed read by the repair or by library sync. When both fail to read the Avatar library in one load, the
 * second says nothing. `images` is the text for any other files.
 */
export function useOpeningReadNotice(worldLoad: object | null | undefined) {
  const load = useRef(worldLoad);
  useEffect(() => { load.current = worldLoad; });
  const said = useRef<{ by: OpeningRead; load: object } | null>(null);

  return useCallback((by: OpeningRead, error: unknown, images?: string) => {
    const avatar = error instanceof ArrivalReadError && error.part === 'avatar';
    if (avatar && said.current && said.current.by !== by && said.current.load === load.current) {
      // One notice covers one failure of the other, so a later failure speaks again.
      said.current = null;
      return;
    }
    if (avatar && load.current) said.current = { by, load: load.current };
    toastReadError(error, images ?? i18n.t(($) => $.game.useLibraryLinking.couldNotReadAvatarLibrary));
  }, []);
}

interface AvatarRepairOptions {
  worldId: string;
  /** The load the world came from. */
  worldLoad: object | null | undefined;
  /** Whether a load was called that is not on screen yet, so `read` still gives the world it replaces. */
  isLoadPending?: () => boolean;
  /** The edited world as the last write left it. */
  read: () => ArrivalWorld;
  write: (repaired: ArrivalWorld, before: ArrivalWorld) => void;
  onReadError: (error: unknown) => void;
}

// The loads whose repair ended. Kept past the editor, which can open several times on one load during play.
const finished = new WeakSet<object>();

/**
 * Places the library Avatars the open world's entities still pick, once for each load, and says so. A repair that
 * failed or was cut short runs again at the next opening.
 */
export function useAvatarRepair(options: AvatarRepairOptions) {
  const { worldLoad } = options;
  const latest = useRef(options);
  useEffect(() => { latest.current = options; });
  const mounted = useMountedRef();

  useEffect(() => {
    if (!worldLoad || finished.has(worldLoad)) return;
    let live = true;
    const current = () => live && mounted.current && !latest.current.isLoadPending?.();
    void (async () => {
      try {
        const reads = await loadRepair(latest.current.read(), latest.current.worldId);
        if (!current()) return;
        const before = latest.current.read();
        const { world, avatars } = repairAvatars(before, reads);
        finished.add(worldLoad);
        if (!avatars) return;
        latest.current.write(world, before);
        toast.info(avatars === 1
          ? i18n.t(($) => $.game.useLibraryLinking.placedOneAvatar)
          : i18n.t(($) => $.game.useLibraryLinking.placedAvatars, { count: avatars }));
      } catch (error) {
        if (current()) latest.current.onReadError(error);
      }
    })();
    return () => { live = false; };
  }, [worldLoad, mounted]);
}
