import { useCallback, useEffect, useRef, useState } from 'react';
import { useDevRoute } from '@/lib/devRouter';
import { profileMergeBridge, type ProfileMergeBridge } from '@/lib/profileMerge/bridge';
import { mergeCategories } from '@/lib/profileMerge/categories';
import { ProfileMergeDialog, type AutosaveSettings } from './ProfileMergeDialog';
import type { ProfileMergeView } from './profileMergeView';
import { useProfileMerge } from './useProfileMerge';

/** A launcher start offers to merge the AppData profile's data, on the menu. The dev route shows a canned step instead. */
export function ProfileMergeHost({ onMerged, onPendingChange, held, autosaveEnabled, autosavesKept }: AutosaveSettings & {
  onMerged: () => void;
  /** Hears whether the merge may still show or is on screen. The restore offer waits for it. */
  onPendingChange?: (pending: boolean) => void;
  held: boolean;
}) {
  const devRoute = useDevRoute();
  // eslint-disable-next-line i18next/no-literal-string -- a dev route's step id
  const devMergeStep = import.meta.env.DEV && devRoute?.modal === 'profileMerge' ? devRoute.tab ?? 'offer' : null;
  // Read when the merge is planned, so a later change of the setting does not plan it again.
  const keptRef = useRef(autosavesKept);
  keptRef.current = autosavesKept;
  const categoriesOf = useCallback((bridge: ProfileMergeBridge) => mergeCategories(bridge, keptRef.current), []);
  const profileMerge = useProfileMerge({
    bridge: devMergeStep ? null : profileMergeBridge(),
    categoriesOf,
    onMerged,
  });
  const { pending } = profileMerge;
  useEffect(() => { onPendingChange?.(pending); }, [pending, onPendingChange]);
  const [devMergeView, setDevMergeView] = useState<ProfileMergeView | null>(null);
  const closeDevMerge = useCallback(() => setDevMergeView(null), []);
  useEffect(() => {
    if (!devMergeStep) return;
    let live = true;
    void import('@/lib/devProfileMergeSample').then(({ devProfileMergeView }) => {
      if (live) setDevMergeView(devProfileMergeView(devMergeStep));
    });
    return () => { live = false; };
  }, [devMergeStep]);

  return (
    <ProfileMergeDialog
      autosaveEnabled={autosaveEnabled}
      autosavesKept={autosavesKept}
      view={held ? null : devMergeStep ? devMergeView : profileMerge.view}
      onMerge={devMergeStep ? closeDevMerge : () => void profileMerge.merge()}
      onNotNow={devMergeStep ? closeDevMerge : profileMerge.notNow}
      onDecline={devMergeStep ? closeDevMerge : profileMerge.decline}
      onDone={devMergeStep ? closeDevMerge : profileMerge.done}
      onRestart={devMergeStep ? closeDevMerge : profileMerge.restart}
    />
  );
}
