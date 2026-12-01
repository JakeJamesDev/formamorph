import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useSettings } from '@/contexts/SettingsContext';
import { useUpdateChecker, type UpdateChecker } from '@/hooks/useUpdateChecker';
import { updateBridge } from '@/lib/updates/updateBridge';

const UpdateCheckerContext = createContext<UpdateChecker | null>(null);

/** The update flow for the whole run, so a download keeps its progress on every screen. */
export function UpdateCheckerProvider({ children }: { children: ReactNode }) {
  return updateBridge()
    ? <BridgeChecker>{children}</BridgeChecker>
    : <UpdateCheckerContext.Provider value={null}>{children}</UpdateCheckerContext.Provider>;
}

function BridgeChecker({ children }: { children: ReactNode }) {
  const { updateChannel } = useSettings();
  const { state, check, download, applyUpdate } = useUpdateChecker(updateChannel);
  const checker = useMemo(() => ({ state, check, download, applyUpdate }), [state, check, download, applyUpdate]);
  return <UpdateCheckerContext.Provider value={checker}>{children}</UpdateCheckerContext.Provider>;
}

/** The update flow on a build with an update bridge, else null. */
export function useAppUpdateChecker(): UpdateChecker | null {
  return useContext(UpdateCheckerContext);
}
