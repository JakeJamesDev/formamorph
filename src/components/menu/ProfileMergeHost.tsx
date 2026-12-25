import { useCallback, useEffect, useState } from 'react';
import { useDevRoute } from '@/lib/devRouter';
import { profileMergeBridge } from '@/lib/profileMerge/bridge';
import { mergeCategories } from '@/lib/profileMerge/categories';
import { ProfileMergeDialog } from './ProfileMergeDialog';
import type { ProfileMergeView } from './profileMergeView';
import { useProfileMerge } from './useProfileMerge';

/** A launcher start offers to merge the AppData profile's data, on the menu. The dev route shows a canned step instead. */
export function ProfileMergeHost({ onMerged, onPendingChange, held }: {
  onMerged: () => void;
  /** Hears whether the merge may still show or is on screen. The restore offer waits for it. */
  onPendingChange?: (pending: boolean) => void;
  held: boolean;
}) {
  const devRoute = useDevRoute();
  // eslint-disable-next-line i18next/no-literal-string -- a dev route's step id
  const devMergeStep = import.meta.env.DEV && devRoute?.modal === 'profileMerge' ? devRoute.tab ?? 'offer' : null;
  const profileMerge = useProfileMerge({
    bridge: devMergeStep ? null : profileMergeBridge(),
    categoriesOf: mergeCategories,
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
      view={held ? null : devMergeStep ? devMergeView : profileMerge.view}
      onMerge={devMergeStep ? closeDevMerge : () => void profileMerge.merge()}
      onNotNow={devMergeStep ? closeDevMerge : profileMerge.notNow}
      onDecline={devMergeStep ? closeDevMerge : profileMerge.decline}
      onDone={devMergeStep ? closeDevMerge : profileMerge.done}
      onRestart={devMergeStep ? closeDevMerge : profileMerge.restart}
    />
  );
}
