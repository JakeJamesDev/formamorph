import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'react-toastify';
import AuthService from '@/services/AuthService';
import MessageService from '@/services/MessageService';
import FeedbackService from '@/services/FeedbackService';
import UserService from '@/services/UserService';
import ReportService from '@/services/ReportService';
import ReviewService from '@/services/ReviewService';
import { COMMUNITY_ENABLED } from '@/lib/featureFlags';
import { DetailedError } from '@/lib/errorDetails';
import { RETRY_REFUSED_MS } from '@/lib/supporterContent/supporterContent';
import { isAgeAttested } from '@/lib/ageGate';
import { isStaff } from '@/lib/roles';
import { useActiveEvents } from '@/lib/useActiveEvents';
import { useContests } from '@/lib/useContests';
import { judgingContestsOf } from '@/lib/contests';
import { refreshEvents } from '@/lib/eventsCache';
import { useListingReviewMeta } from '@/lib/useListingReviewMeta';
import { useSession } from '@/contexts/SessionContext';
import type { ServerEvent } from '@/types';
import { i18n } from '@/i18n/instance';

export interface CommunityCountsValue {
  unreadMessages: number;
  /** The loudest unread message, which colors the badge. Null when nothing is new. */
  messageSeverity: string | null;
  setUnreadMessages: (unread: number) => void;
  /** Feedback threads with a reply the player has not seen. */
  unreadBugs: number;
  unreadFollows: number;
  /** Open reports plus waiting reviews, for staff. */
  staffWork: number;
  /** Re-read the follow count after the feed was read. */
  notificationsRead: () => void;
  /** Re-read the feedback count after a thread was opened or answered. */
  bugsChanged: () => void;
  /** Re-read the staff count after a queue changed. */
  queuesChanged: () => void;
  /** The running events, polled. */
  activeEvents: ServerEvent[];
  /** Every contest, running and archived, for place badges. */
  contests: ServerEvent[];
  /** What the acknowledge poster may show: running events plus contests waiting on results. */
  announceable: ServerEvent[];
}

const CommunityCountsContext = createContext<CommunityCountsValue | null>(null);

interface ProviderProps {
  children: ReactNode;
  /** Holds the one-time unread toast until this turns false. */
  announcementHeld?: boolean;
}

/** The badge counts and the events poll, for every screen. */
export function CommunityCountsProvider({ children, announcementHeld = false }: ProviderProps) {
  const { isAuthenticated, currentUser } = useSession();
  const staff = COMMUNITY_ENABLED && isAuthenticated && isStaff(currentUser);

  const [unreadMessages, setUnreadMessages] = useState(0);
  const [messageSeverity, setMessageSeverity] = useState<string | null>(null);
  const [unreadBugs, setUnreadBugs] = useState(0);
  const [bugCountNonce, setBugCountNonce] = useState(0);
  const [unreadFollows, setUnreadFollows] = useState(0);
  const [followCountNonce, setFollowCountNonce] = useState(0);
  const [openReports, setOpenReports] = useState(0);
  const [waitingReviews, setWaitingReviews] = useState(0);
  const [reportCountNonce, setReportCountNonce] = useState(0);
  const listingReview = useListingReviewMeta(staff);

  // One announcement per session; it waits while held and shows once released.
  const announcedUnreadRef = useRef(false);
  const [pendingAnnouncement, setPendingAnnouncement] = useState<number | null>(null);
  useEffect(() => {
    if (announcementHeld || pendingAnnouncement === null) return;
    toast.info(pendingAnnouncement === 1
      ? i18n.t(($) => $.game.communityCounts.newMessage)
      : i18n.t(($) => $.game.communityCounts.unreadMessages, { count: pendingAnnouncement }));
    setPendingAnnouncement(null);
  }, [announcementHeld, pendingAnnouncement]);

  // Counted: the session effect and the events poll both read, so a stale account's reply must lose.
  const unreadReadId = useRef(0);
  // A token the server refused is not sent again on every poll.
  const refusedRef = useRef<{ token: string; until: number } | null>(null);
  const refreshUnreadCount = useCallback(() => {
    // Read from the flag, not the context: the events poll holds this callback.
    if (!COMMUNITY_ENABLED || !isAgeAttested() || !AuthService.isAuthenticated()) return;
    const { token } = AuthService;
    const refused = refusedRef.current;
    if (refused && refused.token === token && Date.now() < refused.until) return;
    const read = (unreadReadId.current += 1);

    MessageService.fetchUnreadCount()
      .then(({ unread, topSeverity }) => {
        if (read !== unreadReadId.current) return;
        setUnreadMessages(unread);
        setMessageSeverity(topSeverity);
        if (unread > 0 && !announcedUnreadRef.current) {
          announcedUnreadRef.current = true;
          setPendingAnnouncement(unread);
        }
      })
      .catch(async (error: unknown) => {
        console.error('Failed to load unread message count:', error);
        if (!token || !(error instanceof DetailedError) || error.status !== 401) return;
        refusedRef.current = { token, until: Date.now() + RETRY_REFUSED_MS };
        if (await AuthService.endIfExpired(token)) toast.info(i18n.t(($) => $.game.communityCounts.sessionExpired));
      });
  }, []);

  // Retires a read still in flight at unmount.
  useEffect(() => () => { unreadReadId.current += 1; }, []);

  useEffect(() => {
    if (!COMMUNITY_ENABLED || !isAuthenticated) {
      setUnreadMessages(0);
      setMessageSeverity(null);
      announcedUnreadRef.current = false;
      setPendingAnnouncement(null);
      // Retires any read still in flight from the session that ended.
      unreadReadId.current += 1;
      return;
    }
    refreshUnreadCount();
  }, [isAuthenticated, refreshUnreadCount]);

  // The server pushes nothing, so each poll also re-reads the unread badge and the contests list.
  const onPoll = useCallback(() => {
    refreshUnreadCount();
    void refreshEvents().catch((error: unknown) => console.error('Failed to load contests:', error));
  }, [refreshUnreadCount]);
  const activeEvents = useActiveEvents({ onPoll });
  const { contests } = useContests(COMMUNITY_ENABLED);
  const announceable = useMemo(
    () => [...activeEvents, ...judgingContestsOf(contests)],
    [activeEvents, contests],
  );

  useEffect(() => {
    if (!staff) {
      setOpenReports(0);
      return;
    }
    let current = true;
    ReportService.fetchOpenCount()
      .then((open) => { if (current) setOpenReports(open); })
      .catch((error: unknown) => console.error('Failed to load the open report count:', error));
    return () => { current = false; };
  }, [staff, currentUser, reportCountNonce]);

  useEffect(() => {
    if (!staff || !listingReview.supported) {
      setWaitingReviews(0);
      return;
    }
    let current = true;
    void ReviewService.fetchCount().then((count) => { if (current) setWaitingReviews(count); });
    return () => { current = false; };
  }, [staff, currentUser, reportCountNonce, listingReview.supported]);

  useEffect(() => {
    if (!COMMUNITY_ENABLED || !isAuthenticated) {
      setUnreadBugs(0);
      return;
    }
    let current = true;
    FeedbackService.fetchUnreadCount()
      .then((unread) => { if (current) setUnreadBugs(unread); })
      .catch((error: unknown) => console.error('Failed to load unread feedback count:', error));
    return () => { current = false; };
  }, [isAuthenticated, bugCountNonce]);

  useEffect(() => {
    if (!COMMUNITY_ENABLED || !isAuthenticated) {
      setUnreadFollows(0);
      return;
    }
    let current = true;
    UserService.fetchNotificationCount()
      .then((unread) => { if (current) setUnreadFollows(unread); })
      .catch((error: unknown) => console.error('Failed to load unread notification count:', error));
    return () => { current = false; };
  }, [isAuthenticated, followCountNonce]);

  const notificationsRead = useCallback(() => setFollowCountNonce((n) => n + 1), []);
  const bugsChanged = useCallback(() => setBugCountNonce((n) => n + 1), []);
  const queuesChanged = useCallback(() => setReportCountNonce((n) => n + 1), []);

  const value = useMemo<CommunityCountsValue>(() => ({
    unreadMessages, messageSeverity, setUnreadMessages, unreadBugs, unreadFollows,
    staffWork: openReports + waitingReviews,
    notificationsRead, bugsChanged, queuesChanged, activeEvents, contests, announceable,
  }), [
    unreadMessages, messageSeverity, unreadBugs, unreadFollows, openReports, waitingReviews,
    notificationsRead, bugsChanged, queuesChanged, activeEvents, contests, announceable,
  ]);

  return <CommunityCountsContext.Provider value={value}>{children}</CommunityCountsContext.Provider>;
}

export function useCommunityCounts(): CommunityCountsValue {
  const value = useContext(CommunityCountsContext);
  if (!value) throw new Error('useCommunityCounts needs a CommunityCountsProvider');
  return value;
}
