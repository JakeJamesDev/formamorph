import type { ReactNode } from 'react';
import { SessionProvider } from '@/contexts/SessionContext';
import { CommunityCountsProvider } from '@/contexts/CommunityCountsContext';
import { UpdateCheckerProvider } from '@/contexts/UpdateCheckerContext';

interface AppOwnersProps {
  children: ReactNode;
  /** Holds the one-time unread toast, as while a game is open. */
  announcementHeld?: boolean;
}

/** The app-wide session, counts, events poll and update flow, which run whichever screen shows. */
export function AppOwners({ children, announcementHeld }: AppOwnersProps) {
  return (
    <SessionProvider>
      <CommunityCountsProvider announcementHeld={announcementHeld}>
        <UpdateCheckerProvider>{children}</UpdateCheckerProvider>
      </CommunityCountsProvider>
    </SessionProvider>
  );
}
