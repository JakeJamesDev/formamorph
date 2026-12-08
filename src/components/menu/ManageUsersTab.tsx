import { Fragment, useState, useEffect, useRef } from "react";
import { toast } from "react-toastify";
import { toastError } from "@/lib/linkToast";
import { formatServerDateTime } from "@/lib/serverDate";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, History, ImageOff, Link2, Mail, MailCheck, RotateCcw, ShieldCheck, ShieldOff } from "lucide-react";
import { SearchField } from "@/components/ui/search-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { UserAvatar } from "@/components/UserAvatar";
import { StatusPill } from "@/components/StatusPill";
import { ASSIGNABLE_ROLES, ROLE_LABELS, canModerate, isAdmin, isStaff, roleOf, type Role } from "@/lib/roles";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LinkedAccountsPanel } from "@/components/menu/LinkedAccountsPanel";
import { PauseAddressesDialog } from "@/components/menu/PauseAddressesDialog";
import { PausedNetworksDialog } from "@/components/menu/PausedNetworksDialog";
import { MessageComposerDialog, type ComposerTarget } from "@/components/menu/MessageComposerDialog";
import { SentMessagesDialog } from "@/components/menu/SentMessagesDialog";
import { MailHistoryDialog } from "@/components/menu/MailHistoryDialog";
import PolicyService from "@/services/PolicyService";
import { API_BASE_URL } from "@/lib/apiBase";
import AuthService from "@/services/AuthService";
import { responseError } from "@/services/responseError";
import MessageService from "@/services/MessageService";
import UserService from "@/services/UserService";
import ReviewService from "@/services/ReviewService";
import { useListingReviewMeta } from "@/lib/useListingReviewMeta";
import { useUserProfile } from "@/contexts/userProfileStore";
import { type WorldRecord } from "@/components/WorldDetails";
import type { AddressPause, AdminUser, LinkedAccount, SentMessage } from "@/types";
import { Tip } from "@/components/ui/tooltip";
import { useMountedRef } from "@/lib/useMountedRef";
import { SuspendDialog } from "@/components/menu/SuspendDialog";
import { suspensionEndLabel, suspensionTemplate } from "@/lib/suspension";
import { languageEnglishName } from "@/i18n/languageSummary";

/** Prefill offered after clearing somebody's picture, so they learn why rather than just finding it gone. */
const AVATAR_REMOVAL_TEMPLATE = {
  subject: 'Your profile image has been removed',
  body: 'Your profile image has been removed from Formamorph. You can upload a new one from your profile at any time.\n\n**Reason:** ',
} as const;

/** How each answer to a policy reads in the table. */
const ANSWER_LABELS = {
  unanswered: { label: 'Not Seen', className: 'text-muted-foreground' },
  declined: { label: 'Declined', className: 'text-destructive' },
  accepted: { label: 'Accepted', className: 'text-success' },
} as const;

type PolicyAnswer = keyof typeof ANSWER_LABELS;

/** A policy answer, defaulting anything unrecognized to unanswered rather than showing nothing. */
const answerOf = (value: unknown): PolicyAnswer =>
  typeof value === 'string' && value in ANSWER_LABELS ? (value as PolicyAnswer) : 'unanswered';

const termsResponseOf = (user: WorldRecord) => answerOf(user.termsResponse);
const privacyResponseOf = (user: WorldRecord) => answerOf(user.privacyResponse);

/** An account's language as staff read it, "Russian (ru)"; the raw tag when English has no name, a dash when none is stored. */
const languageLabel = (value: unknown): string => {
  if (typeof value !== 'string' || value === '') return '—';
  const name = languageEnglishName(value);
  return name ? `${name} (${value})` : value;
};

/** Sortable columns, in table order. Actions holds controls rather than data, so it isn't one. */
const SORT_COLUMNS = [
  { key: 'username', label: 'Account' },
  { key: 'type', label: 'Type' },
  { key: 'status', label: 'Status' },
  { key: 'privacy', label: 'Privacy' },
  { key: 'terms', label: 'Terms' },
] as const;

type SortKey = (typeof SORT_COLUMNS)[number]['key'];
type SortOrder = 'asc' | 'desc';

interface ManageUsersTabProps {
  /** Whether the tab is visible; drives the fetch so a hidden tab isn't loading users. */
  active: boolean;
}

/** Admin Panel → Users. Lists accounts, activates/suspends them, and sends direct messages. Owns its own
 *  paging/search state; broadcasts live in their own tab. */
export function ManageUsersTab({ active }: ManageUsersTabProps) {
  const [users, setUsers] = useState<WorldRecord[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userCurrentPage, setUserCurrentPage] = useState(1);
  const [userTotalPages, setUserTotalPages] = useState(1);
  // Bumped to (re)run a search even when the page is already 1 (where a page reset wouldn't change state).
  const [searchNonce, setSearchNonce] = useState(0);
  // Sorting is server-side: the table is paged, so ordering the rows in hand would sort one page.
  // Null means the server's own default, newest signup first.
  const [sort, setSort] = useState<SortKey | null>(null);
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  // Every direct message ever sent, for the All Messages button — not just this page's worth.
  const [directTotal, setDirectTotal] = useState(0);
  // Tokens each fetch so a stale one can't overwrite the table (page change / re-search mid-flight).
  const fetchReqRef = useRef(0);
  // The request id still matches after an unmount, so it alone cannot stop a late answer.
  const mountedRef = useMountedRef();

  // Selection carries id → username rather than ids alone: it survives paging and re-searching, and a
  // user picked on an earlier page is no longer on screen to look their name up from at send time.
  const [selected, setSelected] = useState<Map<string, string>>(new Map());
  const [composerTarget, setComposerTarget] = useState<ComposerTarget | null>(null);
  const [composerPrefill, setComposerPrefill] = useState<{ subject: string; body: string } | null>(null);
  // Offered after a suspension applies; declining leaves the suspension in place either way.
  const [suspendedUser, setSuspendedUser] = useState<WorldRecord | null>(null);
  // The row whose length is being chosen, and whether the request that follows is still running.
  const [pendingSuspend, setPendingSuspend] = useState<WorldRecord | null>(null);
  const [suspendBusy, setSuspendBusy] = useState(false);
  // The sent list serves both entry points: unfiltered, or narrowed to one user via `historyUser`.
  const [showSentMessages, setShowSentMessages] = useState(false);
  const [historyUser, setHistoryUser] = useState<{ id: string; username: string } | null>(null);
  const [mailUser, setMailUser] = useState<{ id: string; username: string; mayClear: boolean } | null>(null);
  // Confirmed before it happens, then offered as a notice afterwards — the same two beats a suspension
  // and a takedown already have.
  const [pendingAvatarRemoval, setPendingAvatarRemoval] = useState<WorldRecord | null>(null);
  const [avatarRemovedFrom, setAvatarRemovedFrom] = useState<WorldRecord | null>(null);
  // Set to the sent message being rewritten; the composer serves both send and edit.
  const [editingMessage, setEditingMessage] = useState<SentMessage | null>(null);
  // Bumped after a send so an open sent list picks the new message up.
  const [sentNonce, setSentNonce] = useState(0);
  // Set to the user whose upload-terms acceptance is about to be cleared.
  const [pendingTermsReset, setPendingTermsReset] = useState<WorldRecord | null>(null);
  // Linked accounts, one row at a time and only when asked for: the server writes an audit row per
  // read, so a count fetched for the whole page would file a look at everybody on it. The open row
  // carries its own loading flag, so a spinner can never point at a different row than the open one.
  const [openLinked, setOpenLinked] = useState<{ id: string; loading: boolean } | null>(null);
  // The last answer per row, so a count survives collapsing. Every open still asks the server again —
  // the log is meant to hold one entry per look, not one per account.
  const [linkedFor, setLinkedFor] = useState<Map<string, LinkedAccount[]>>(new Map());
  // Set to the user whose addresses the pause dialog is about to pause.
  const [pendingPause, setPendingPause] = useState<WorldRecord | null>(null);
  const [pauseBusy, setPauseBusy] = useState(false);
  const [showPausedNetworks, setShowPausedNetworks] = useState(false);

  // The app's one profile dialog, so a staff member sees an account exactly as the room does.
  const { openProfile } = useUserProfile();

  const adminUsername = String(AuthService.getCurrentUser()?.username || 'Admin');
  // Changing what somebody *is* belongs to an administrator; the rest of this table is any staff's.
  const viewer = AuthService.getCurrentUser();
  const viewerIsAdmin = isAdmin(viewer);
  // The tab is already behind a staff gate; the linked-accounts control checks again so the one control
  // that reads where somebody was cannot be reached by an account the gate ever lets through.
  const viewerIsStaff = isStaff(viewer);
  /** Whether the signed-in account may act on this row at all — staff moderate the room, not each other. */
  const mayModerate = (user: WorldRecord) => canModerate(viewer, user);

  const userIdOf = (user: WorldRecord) => String(user._id || user.id);
  const usernameOf = (user: WorldRecord) => String(user.username || 'user');

  // Trust is an administrator's, and means nothing on a server without listing review.
  const review = useListingReviewMeta(active && viewerIsAdmin);
  const isTrusted = (user: WorldRecord) => typeof user.trustedAt === 'string' && user.trustedAt !== '';
  // Staff skip review without a grant, so a toggle on them would visibly do nothing.
  const mayTrust = (user: WorldRecord) => viewerIsAdmin && review.supported && !isStaff(user);

  /** Grant or revoke one account's trust; the row follows the server's answer. */
  const changeTrust = async (user: WorldRecord, trusted: boolean) => {
    try {
      const answer = await ReviewService.setTrusted(userIdOf(user), trusted);
      if (!mountedRef.current) return;
      setUsers((prev) => prev.map((row) =>
        userIdOf(row) === userIdOf(user) ? { ...row, trustedAt: answer.trustedAt } : row
      ));
      toast.success(answer.trustedAt
        ? `${usernameOf(user)} is a trusted author`
        : `${usernameOf(user)} is no longer trusted`);
    } catch (error) {
      if (mountedRef.current) toastError(error, trusted ? 'Failed to trust this account' : 'Failed to remove trust');
    }
  };

  const toggleSelected = (user: WorldRecord) => {
    const userId = userIdOf(user);
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(userId)) next.delete(userId);
      else next.set(userId, usernameOf(user));
      return next;
    });
  };

  const allOnPageSelected = users.length > 0 && users.every((user) => selected.has(userIdOf(user)));

  const togglePage = () => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (allOnPageSelected) users.forEach((user) => next.delete(userIdOf(user)));
      else users.forEach((user) => next.set(userIdOf(user), usernameOf(user)));
      return next;
    });
  };

  const selectedRecipients = [...selected].map(([id, username]) => ({ id, username }));

  // Nothing on screen yet, so there is nothing to dim — the skeleton is the only thing to show.
  const isFirstLoad = isLoadingUsers && users.length === 0;
  // A reload of rows already on screen: dim them in place instead.
  const isRefreshing = isLoadingUsers && users.length > 0;

  // Fetch users from the server
  const fetchUsers = async () => {
    if (!active) return;

    const reqId = ++fetchReqRef.current;
    setIsLoadingUsers(true);

    try {
      // Fetch users from the API. Encode the query so a term with & or # can't break the URL.
      const query = new URLSearchParams({ page: String(userCurrentPage), limit: '10', search: userSearchQuery });
      if (sort) {
        query.set('sort', sort);
        query.set('order', sortOrder);
      }
      const response = await fetch(`${API_BASE_URL}/users?${query}`, {
        headers: {
          'Authorization': `Bearer ${AuthService.token}`
        }
      });

      if (!response.ok) throw await responseError(response, 'Failed to fetch users', ['message']);

      const result = await response.json();
      if (!mountedRef.current || reqId !== fetchReqRef.current) return; // superseded by a newer fetch (page change / re-search)

      if (result.success) {
        setUsers(result.data);

        // Calculate total pages
        const total = result.total || 0;
        const pages = Math.ceil(total / 10);
        setUserTotalPages(pages > 0 ? pages : 1);
      } else {
        console.error('Error fetching users:', result.error);
        toastError(new Error(result.error), 'Failed to fetch users');
        setUsers([]);
      }
    } catch (error) {
      console.error('Error in fetchUsers:', error);
      if (mountedRef.current && reqId === fetchReqRef.current) {
        toastError(error, 'Failed to connect to server');
        setUsers([]);
      }
    } finally {
      if (mountedRef.current && reqId === fetchReqRef.current) setIsLoadingUsers(false);
    }
  };

  /**
   * Activate or suspend one account.
   *
   * @param days - For a suspension, the length in days, or null for no end. Ignored when activating.
   * @returns Whether the server accepted the change
   */
  const handleUserStatusChange = async (
    userId: string,
    newStatus: string,
    days: number | null = null
  ): Promise<boolean> => {
    try {
      // Call API to update user status - use the same endpoint for both actions
      const endpoint = `${API_BASE_URL}/users/${userId}/status`;

      const response = await fetch(endpoint, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${AuthService.token}`
        },
        body: JSON.stringify(newStatus === 'suspended' ? { status: newStatus, days } : { status: newStatus })
      });

      if (!response.ok) {
        throw await responseError(response, `Failed to ${newStatus === "normal" ? "activate" : "suspend"} user`);
      }

      const body = await response.json().catch(() => null) as { user?: Partial<AdminUser> } | null;
      if (!mountedRef.current) return true;

      // The row takes status and end from the answer, not the request; no user falls back to the request.
      const status = body?.user?.status ?? newStatus;
      const suspendedUntil = body?.user?.suspendedUntil ?? null;

      // Update the user in the list. Matched through `userIdOf`, not `user._id` alone: this endpoint
      // returns `id`, so an `_id`-only comparison never matched and the row's buttons kept showing the
      // old status until a search refetched the table.
      setUsers(prev => prev.map(user =>
        userIdOf(user) === userId ? { ...user, status, suspendedUntil } : user
      ));

      toast.success(newStatus === "normal" ? 'Account activated' : 'Account suspended');

      // The suspension itself has already applied; the notice is an optional follow-up so the user
      // learns why. Declining leaves them suspended and simply unexplained.
      if (newStatus === "suspended") {
        const suspended = users.find((user) => userIdOf(user) === userId);
        if (suspended) setSuspendedUser({ ...suspended, status, suspendedUntil });
      }
      return true;
    } catch (error) {
      console.error('Error updating user status:', error);
      if (mountedRef.current) toastError(error, `Failed to ${newStatus === "normal" ? "activate" : "suspend"} user`);
      return false;
    }
  };

  /** Suspend the row the dialog is open on, closing the dialog once the server accepts. */
  const confirmSuspend = async (days: number | null) => {
    if (!pendingSuspend) return;

    setSuspendBusy(true);
    const accepted = await handleUserStatusChange(userIdOf(pendingSuspend), 'suspended', days);
    if (!mountedRef.current) return;

    setSuspendBusy(false);
    if (accepted) setPendingSuspend(null);
  };

  // Fetch users when the dialog opens, the page changes, or a search is triggered. Driving the search
  // through state (not a direct call) means one fetch with the current page/query — no stale-page double
  // fetch. React batches the page-reset + nonce bump into a single render, so this fires exactly once.
  useEffect(() => {
    if (active) {
      fetchUsers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, userCurrentPage, searchNonce, sort, sortOrder]);

  // The count on the All Messages button. Refreshed after a send, and cheap: one row is asked for and
  // only the total read off it.
  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    MessageService.fetchSent({ page: 1, limit: 1, audience: 'direct' })
      .then((result) => { if (!cancelled) setDirectTotal(result.total); })
      // A missing count leaves the button unlabeled rather than breaking the tab.
      .catch((error) => console.error('Failed to count sent messages:', error));

    return () => { cancelled = true; };
  }, [active, sentNonce]);

  /** Take over a column, or flip it when it is already the one being sorted by. */
  const sortBy = (key: SortKey) => {
    setSortOrder((prev) => (sort === key && prev === 'asc' ? 'desc' : 'asc'));
    setSort(key);
    // The rows on page three of a name sort are not the rows on page three of a status sort.
    setUserCurrentPage(1);
  };

  /**
   * Promote or demote one account.
   *
   * Administrators are deliberately absent from both ends: one is made by hand on the server, and an
   * existing one cannot be changed from here, so the dropdown never offers either.
   */
  const changeRole = async (user: WorldRecord, accountType: Role) => {
    const previous = roleOf(user);
    if (accountType === previous) return;

    try {
      const response = await fetch(`${API_BASE_URL}/users/${userIdOf(user)}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${AuthService.token}`
        },
        body: JSON.stringify({ accountType }),
      });

      if (!response.ok) throw await responseError(response, 'Failed to change the account type');

      // Written into the row rather than refetched, so the badge and the moderation controls on it
      // follow immediately — a demoted moderator becomes actionable in place.
      setUsers((prev) => prev.map((row) =>
        userIdOf(row) === userIdOf(user) ? { ...row, accountType } : row
      ));

      toast.success(accountType === 'normal'
        ? `${usernameOf(user)} is a normal account again`
        : `${usernameOf(user)} is now a ${ROLE_LABELS[accountType].toLowerCase()}`);
    } catch (error) {
      toastError(error, 'Failed to change the account type');
    }
  };

  /** Clear one user's acceptance, so the gate is shown to them again on their next publish. */
  const resetTerms = async (user: WorldRecord) => {
    try {
      await PolicyService.resetUploadGate(userIdOf(user));
      // Reflect it in the row rather than waiting for a refetch, so the reset button disables itself.
      setUsers((prev) => prev.map((row) =>
        userIdOf(row) === userIdOf(user) ? { ...row, termsResponse: 'unanswered' } : row
      ));
      toast.success(`${usernameOf(user)} will be asked to accept the terms again`);
    } catch (error) {
      toastError(error, 'Failed to reset the terms');
    }
  };

  /** Clear one user's profile image, then offer to tell them why. */
  const removeAvatar = async (user: WorldRecord) => {
    try {
      await AuthService.removeUserAvatar(userIdOf(user));
      // Cleared in the row rather than refetched, so the control disappears with the picture.
      setUsers((prev) => prev.map((row) =>
        userIdOf(row) === userIdOf(user) ? { ...row, avatarUrl: null } : row
      ));
      toast.success(`Removed the profile image of ${usernameOf(user)}`);
      setAvatarRemovedFrom(user);
    } catch (error) {
      toastError(error, 'Failed to remove the profile image');
    }
  };

  const runSearch = () => {
    setUserCurrentPage(1);
    setSearchNonce((n) => n + 1);
  };

  /**
   * Open or close one row's linked accounts, asking the server each time it opens.
   *
   * An account nobody shares an address with has nothing to expand into, so the panel closes itself
   * again and the row is left showing the zero.
   */
  const toggleLinked = async (user: WorldRecord) => {
    const userId = userIdOf(user);
    if (openLinked?.id === userId) {
      setOpenLinked(null);
      return;
    }

    // Guarded on the id throughout: a second row opened mid-flight owns the panel, and this answer
    // belongs to the row nobody is looking at any more.
    const forThisRow = (next: { id: string; loading: boolean } | null) =>
      setOpenLinked((open) => (open?.id === userId ? next : open));

    setOpenLinked({ id: userId, loading: true });
    try {
      const accounts = await UserService.fetchLinkedAccounts(userId);
      setLinkedFor((prev) => new Map(prev).set(userId, accounts));
      forThisRow(accounts.length > 0 ? { id: userId, loading: false } : null);
    } catch (error) {
      forThisRow(null);
      toastError(error, 'Failed to load their linked accounts');
    }
  };

  /** The row's active address pause, as the user list carries it. */
  const pauseOf = (user: WorldRecord): AddressPause =>
    (user.addressPause as AddressPause | undefined) ?? { count: 0, expiresAt: null };

  /** Put the server's answer on one row. */
  const setRowPause = (userId: string, pause: AddressPause) =>
    setUsers((prev) => prev.map((row) => (userIdOf(row) === userId ? { ...row, addressPause: pause } : row)));

  /** Pause the dialog's user's recent addresses, closing the dialog once the server accepts. */
  const confirmPause = async (days: number) => {
    if (!pendingPause) return;
    const userId = userIdOf(pendingPause);

    setPauseBusy(true);
    try {
      const pause = await UserService.pauseAddresses(userId, days);
      if (!mountedRef.current) return;
      setRowPause(userId, pause);
      toast.success(`Paused ${usernameOf(pendingPause)}’s addresses for ${days} days`);
      setPendingPause(null);
    } catch (error) {
      toastError(error, 'Failed to pause their addresses');
    } finally {
      if (mountedRef.current) setPauseBusy(false);
    }
  };

  /** End one user's address pause now. */
  const endPause = async (user: WorldRecord) => {
    const userId = userIdOf(user);

    setPauseBusy(true);
    try {
      const pause = await UserService.endAddressPause(userId);
      if (!mountedRef.current) return;
      setRowPause(userId, pause);
      toast.success(`Ended the pause on ${usernameOf(user)}’s addresses`);
    } catch (error) {
      toastError(error, 'Failed to end the address pause');
    } finally {
      if (mountedRef.current) setPauseBusy(false);
    }
  };

  /** Bring one linked account up in the table, which is where the moderation controls are. */
  const findAccount = (username: string) => {
    setOpenLinked(null);
    setUserSearchQuery(username);
    runSearch();
  };

  return (
    <>
      <div className="py-4 w-full min-w-0">
          {/* Search controls */}
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <SearchField
              placeholder="Search users"
              className="flex-grow"
              value={userSearchQuery}
              onChange={setUserSearchQuery}
              onClear={() => { setUserSearchQuery(''); runSearch(); }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  runSearch();
                }
              }}
            />

            <Button
              variant="outline"
              size="sm"
              onClick={runSearch}
            >
              Search
            </Button>
          </div>

          {/* Message actions: the current selection, or the direct-message history. */}
          <div className="flex flex-wrap gap-2 mb-6">
            <Button
              variant="outline"
              size="sm"
              disabled={selected.size === 0}
              onClick={() => { setComposerPrefill(null); setComposerTarget({ broadcast: false, recipients: selectedRecipients }); }}
            >
              <Mail className="mr-2 h-4 w-4" />
              Message Selected{selected.size > 0 ? ` (${selected.size})` : ''}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => { setHistoryUser(null); setShowSentMessages(true); }}
            >
              <History className="mr-2 h-4 w-4" /> All Messages ({directTotal})
            </Button>

            {viewerIsStaff && (
              <Button variant="outline" size="sm" onClick={() => setShowPausedNetworks(true)}>
                <ShieldOff className="mr-2 h-4 w-4" /> Paused Networks
              </Button>
            )}

            {selected.size > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setSelected(new Map())}>
                Clear Selection
              </Button>
            )}
          </div>

          {/* Users table */}
          <div className="w-full overflow-hidden border rounded-lg">
            <table className="w-full divide-y divide-border">
              <thead className="bg-muted">
                <tr>
                  <th scope="col" className="px-3 py-3 w-10">
                    <Checkbox
                      checked={allOnPageSelected}
                      onCheckedChange={togglePage}
                      aria-label="Select all users on this page"
                    />
                  </th>
                  {SORT_COLUMNS.map((column) => (
                    <Fragment key={column.key}>
                    <th
                      scope="col"
                      className="px-3 py-3 text-left text-meta font-medium text-muted-foreground uppercase tracking-wider"
                      // Tells a screen reader which way the table is ordered, and by which column.
                      aria-sort={sort === column.key ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                    >
                      <button
                        type="button"
                        className="flex items-center gap-1 uppercase tracking-wider hover:text-foreground"
                        onClick={() => sortBy(column.key)}
                      >
                        {column.label}
                        {sort === column.key
                          ? (sortOrder === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)
                          : <ArrowUpDown className="h-3 w-3 opacity-40" />}
                      </button>
                    </th>
                    {/* Not sortable: the server has no language sort. */}
                    {column.key === 'type' && (
                      <th scope="col" className="px-3 py-3 text-left text-meta font-medium text-muted-foreground uppercase tracking-wider">
                        Language
                      </th>
                    )}
                    </Fragment>
                  ))}
                  <th scope="col" className="px-3 py-3 text-left text-meta font-medium text-muted-foreground uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              {/* A refetch dims the rows in place rather than swapping them for a skeleton: the
                  skeleton is a different height and a fixed five rows, so sorting or paging a full page
                  collapsed the table and sprang it back. The skeleton is only for the first load, when
                  there is nothing to dim. */}
              <tbody
                className={`bg-background divide-y divide-border transition-opacity${
                  isRefreshing ? ' opacity-50 pointer-events-none' : ''
                }`}
                aria-busy={isLoadingUsers}
              >
                {isFirstLoad ? (
                  Array(5).fill(0).map((_, index) => (
                    <tr key={index}>
                      <td className="px-3 py-3">
                        <Skeleton className="h-4 w-4" />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <Skeleton className="h-4 w-24" />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <Skeleton className="h-4 w-16" />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <Skeleton className="h-4 w-20" />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <Skeleton className="h-4 w-20" />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <Skeleton className="h-4 w-20" />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <Skeleton className="h-4 w-20" />
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <Skeleton className="h-8 w-20" />
                      </td>
                    </tr>
                  ))
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-4 text-center text-muted-foreground">
                      No users found.
                    </td>
                  </tr>
                ) : (
                  users.map((user) => {
                    // Get the user ID (server uses _id)
                    const userId = user._id || user.id;

                    const linked = linkedFor.get(userId);
                    const endLabel = suspensionEndLabel(user.suspendedUntil);
                    // The open state when it belongs to this row, so the panel reads its loading flag
                    // from something already narrowed rather than re-testing the id.
                    const expanded = openLinked?.id === userId ? openLinked : null;

                    return (
                      <Fragment key={userId}>
                        <tr>
                        <td className="px-3 py-3">
                          <Checkbox
                            checked={selected.has(userId)}
                            onCheckedChange={() => toggleSelected(user)}
                            aria-label={`Select ${user.username}`}
                          />
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <UserAvatar
                              username={user.username as string | undefined}
                              avatarUrl={user.avatarUrl as string | null | undefined}
                              size="sm"
                            />
                            <div className="min-w-0">
                              {/* The name opens the profile: moderating an account without being able to
                                  see it is guesswork, and the image is half of what gets reported. */}
                              <button
                                type="button"
                                className="block max-w-[14rem] truncate text-label font-medium text-foreground hover:underline"
                                onClick={() => openProfile(userId, usernameOf(user))}
                              >
                                {user.username}
                              </button>
                              {viewerIsAdmin && isTrusted(user) && (
                                <span className="inline-flex rounded-full bg-info/10 px-2 text-meta font-semibold leading-5 text-info">
                                  Trusted
                                </span>
                              )}
                              {/* The server sends the address to administrators only. */}
                              {viewerIsAdmin && (
                                <div className="max-w-[14rem] truncate select-all text-helper text-muted-foreground">
                                  {typeof user.email === 'string' && user.email ? user.email : 'No email'}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {viewerIsAdmin && roleOf(user) !== 'admin' ? (
                            <Select
                              value={roleOf(user)}
                              onValueChange={(value) => changeRole(user, value as Role)}
                            >
                              <SelectTrigger className="h-8 w-[110px]" aria-label={`Role for ${usernameOf(user)}`}>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {ASSIGNABLE_ROLES.map((role) => (
                                  <SelectItem key={role} value={role}>{ROLE_LABELS[role]}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            /* An administrator is made on the server and nowhere else, so there is nothing
                               to offer here — and a moderator changes nobody. */
                            <div className="text-helper text-muted-foreground">
                              {ROLE_LABELS[roleOf(user)]}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-helper text-muted-foreground">
                          {languageLabel(user.language)}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <StatusPill status={user.status as string | null | undefined} />
                          {/* A suspension with no end shows no date. */}
                          {user.status === 'suspended' && endLabel && (
                            <div className="text-helper text-muted-foreground">until {endLabel}</div>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className={`text-label ${ANSWER_LABELS[privacyResponseOf(user)].className}`}>
                            {ANSWER_LABELS[privacyResponseOf(user)].label}
                          </span>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          {/* Only an answer given against the current wording counts, so someone whose
                              acceptance a change invalidated reads as Not Seen — which is what the gate
                              will treat them as. Nothing to reset unless they answered. */}
                          <div className="flex items-center gap-1">
                            <span className={`text-label ${ANSWER_LABELS[termsResponseOf(user)].className}`}>
                              {ANSWER_LABELS[termsResponseOf(user)].label}
                            </span>
                            <Tip tip="Reset terms" labelsChild={false}>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                aria-label={`Reset terms for ${usernameOf(user)}`}
                                disabled={termsResponseOf(user) === 'unanswered' || !mayModerate(user)}
                                onClick={() => setPendingTermsReset(user)}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            </Tip>
                          </div>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-label font-medium">
                          <div className="flex flex-wrap gap-2">
                            {/* Split button, as the in-game Regenerate one: the common action on the
                                left, the rarer one behind the caret, for one button's worth of row width. */}
                            <div className="flex">
                              <Button
                                size="sm"
                                variant="outline"
                                className="rounded-r-none"
                                aria-label={`Message ${usernameOf(user)}`}
                                onClick={() => {
                                  setComposerPrefill(null);
                                  setComposerTarget({
                                    broadcast: false,
                                    recipients: [{ id: userId, username: usernameOf(user) }],
                                  });
                                }}
                              >
                                <Mail className="mr-1 h-3 w-3" /> Message
                              </Button>
                              <Popover>
                                <PopoverTrigger asChild pressOpen>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="rounded-l-none border-l-0 px-2"
                                    aria-label={`More message options for ${usernameOf(user)}`}
                                  >
                                    <ChevronDown className="h-3 w-3" />
                                  </Button>
                                </PopoverTrigger>
                                {/* `PopoverClose`: the action opens a dialog, and a popover left open
                                    behind it would still be there when the dialog closes. */}
                                <PopoverContent align="start" className="w-40 p-1">
                                  <PopoverClose asChild>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="w-full justify-start"
                                      onClick={() => {
                                        setHistoryUser({ id: userId, username: usernameOf(user) });
                                        setShowSentMessages(true);
                                      }}
                                    >
                                      <History className="mr-2 h-3.5 w-3.5" /> History ({Number(user.messageCount) || 0})
                                    </Button>
                                  </PopoverClose>

                                  <PopoverClose asChild>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="w-full justify-start"
                                      aria-label={`Mail History for ${usernameOf(user)}`}
                                      onClick={() => setMailUser({ id: userId, username: usernameOf(user), mayClear: mayModerate(user) })}
                                    >
                                      <MailCheck className="mr-2 h-3.5 w-3.5" /> Mail History
                                    </Button>
                                  </PopoverClose>

                                  {mayTrust(user) && (
                                    <PopoverClose asChild>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="w-full justify-start"
                                        aria-label={`${isTrusted(user) ? 'Remove trust from' : 'Trust'} ${usernameOf(user)}`}
                                        onClick={() => void changeTrust(user, !isTrusted(user))}
                                      >
                                        <ShieldCheck className="mr-2 h-3.5 w-3.5" />
                                        {isTrusted(user) ? 'Remove Trust' : 'Trust Author'}
                                      </Button>
                                    </PopoverClose>
                                  )}

                                  {/* Only when there is one, and only on somebody this viewer may act on:
                                      an inert row would read as a missing permission. */}
                                  {user.avatarUrl && mayModerate(user) ? (
                                    <PopoverClose asChild>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="w-full justify-start text-destructive hover:text-destructive"
                                        aria-label={`Remove the profile image of ${usernameOf(user)}`}
                                        onClick={() => setPendingAvatarRemoval(user)}
                                      >
                                        <ImageOff className="mr-2 h-3.5 w-3.5" /> Remove Image
                                      </Button>
                                    </PopoverClose>
                                  ) : null}
                                </PopoverContent>
                              </Popover>
                            </div>

                            {user.status !== "normal" && mayModerate(user) && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-success hover:text-success/80"
                                onClick={() => handleUserStatusChange(userId, "normal")}
                              >
                                Activate
                              </Button>
                            )}

                            {/* Also on a suspended row, to set a new end. */}
                            {mayModerate(user) && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-destructive hover:text-destructive/80"
                                onClick={() => setPendingSuspend(user)}
                              >
                                Suspend
                              </Button>
                            )}

                            {/* The count appears once it has been asked for; see `openLinked` for why
                                it is never asked for the whole page. */}
                            {viewerIsStaff && (
                              <Tip tip="Accounts that share a network address with this one" labelsChild={false}>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  aria-expanded={expanded !== null}
                                  aria-label={`Linked accounts for ${usernameOf(user)}`}
                                  onClick={() => toggleLinked(user)}
                                >
                                  <Link2 className="mr-1 h-3 w-3" />
                                  Linked{linked ? ` (${linked.length})` : ''}
                                </Button>
                              </Tip>
                            )}

                            {/* Fixed width, so switching between the two labels never moves a control. */}
                            {viewerIsStaff && mayModerate(user) && (pauseOf(user).expiresAt ? (
                              <Tip tip={`Paused until ${formatServerDateTime(pauseOf(user).expiresAt as string)}`} labelsChild={false}>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="w-36"
                                  disabled={pauseBusy}
                                  aria-label={`End the pause on ${usernameOf(user)}’s addresses`}
                                  onClick={() => endPause(user)}
                                >
                                  End Pause
                                </Button>
                              </Tip>
                            ) : (
                              <Tip tip="Pause new accounts, feedback and reports from their recent networks" labelsChild={false}>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="w-36 text-destructive hover:text-destructive/80"
                                  disabled={pauseBusy}
                                  aria-label={`Pause ${usernameOf(user)}’s addresses`}
                                  onClick={() => setPendingPause(user)}
                                >
                                  Pause Addresses
                                </Button>
                              </Tip>
                            ))}
                          </div>
                        </td>
                        </tr>

                        {expanded && (
                          <tr>
                            <td colSpan={8} className="bg-muted/40 px-6 py-4">
                              <LinkedAccountsPanel
                                accounts={linked}
                                loading={expanded.loading}
                                onFind={findAccount}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination. Kept mounted through a reload and dimmed with the rows — unmounting it on every
              refetch took the whole row out of the layout and put it back, which read as a flash. */}
          {users.length > 0 && (
            <div
              className={`flex justify-center gap-2 mt-6 transition-opacity${
                isRefreshing ? ' opacity-50 pointer-events-none' : ''
              }`}
            >
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const newPage = Math.max(userCurrentPage - 1, 1);
                  setUserCurrentPage(newPage);
                }}
                disabled={userCurrentPage <= 1}
              >
                Previous
              </Button>

              <span className="px-4 py-2 text-label">
                Page {userCurrentPage} of {userTotalPages}
              </span>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const newPage = Math.min(userCurrentPage + 1, userTotalPages);
                  setUserCurrentPage(newPage);
                }}
                disabled={userCurrentPage >= userTotalPages}
              >
                Next
              </Button>
            </div>
          )}
      </div>

      {composerTarget && (
      <MessageComposerDialog
        open
        onOpenChange={(isOpen) => { if (!isOpen) { setComposerTarget(null); setComposerPrefill(null); } }}
        target={composerTarget}
        adminUsername={adminUsername}
        initialSubject={composerPrefill?.subject}
        initialBody={composerPrefill?.body}
        initialSeverity={composerPrefill ? 'urgent' : 'info'}
        initialScope={composerPrefill ? 'pinned' : 'existing'}
        onSent={() => setSentNonce((n) => n + 1)}
      />
    )}

    <SentMessagesDialog
      open={showSentMessages}
      onOpenChange={setShowSentMessages}
      userId={historyUser?.id}
      username={historyUser?.username}
      refreshNonce={sentNonce}
      onEdit={setEditingMessage}
    />

    {mailUser && (
      <MailHistoryDialog
        open
        onOpenChange={(isOpen) => { if (!isOpen) setMailUser(null); }}
        userId={mailUser.id}
        username={mailUser.username}
        mayClear={mailUser.mayClear}
      />
    )}

    {/* An edit reuses the composer, addressed to whoever the message went to. */}
    {editingMessage && (
      <MessageComposerDialog
        open
        onOpenChange={(isOpen) => { if (!isOpen) setEditingMessage(null); }}
        target={{
          broadcast: false,
          recipients: editingMessage.recipient
            ? [{ id: editingMessage.recipient.id, username: editingMessage.recipient.username ?? 'user' }]
            : [],
        }}
        adminUsername={adminUsername}
        editing={editingMessage}
        onSent={() => setSentNonce((n) => n + 1)}
      />
    )}

    <ConfirmDialog
      open={pendingTermsReset !== null}
      onOpenChange={(isOpen) => { if (!isOpen) setPendingTermsReset(null); }}
      title="Ask this user to accept the terms again?"
      description={`${pendingTermsReset ? usernameOf(pendingTermsReset) : ''} must accept the Upload Gate again before they publish anything, including updates to what they already published.`}
      confirmLabel="Reset Terms"
      onConfirm={() => {
        if (pendingTermsReset) resetTerms(pendingTermsReset);
        setPendingTermsReset(null);
      }}
      onCancel={() => setPendingTermsReset(null)}
    />

    <PausedNetworksDialog
      open={showPausedNetworks}
      onOpenChange={setShowPausedNetworks}
      onEnded={fetchUsers}
    />

    <PauseAddressesDialog
      open={pendingPause !== null}
      onOpenChange={(isOpen) => { if (!isOpen && !pauseBusy) setPendingPause(null); }}
      username={pendingPause ? usernameOf(pendingPause) : ''}
      onConfirm={confirmPause}
      busy={pauseBusy}
    />

    <SuspendDialog
      open={pendingSuspend !== null}
      onOpenChange={(isOpen) => { if (!isOpen && !suspendBusy) setPendingSuspend(null); }}
      username={pendingSuspend ? usernameOf(pendingSuspend) : ''}
      alreadySuspended={pendingSuspend?.status === 'suspended'}
      onConfirm={confirmSuspend}
      busy={suspendBusy}
    />

    <ConfirmDialog
      open={suspendedUser !== null}
      onOpenChange={(isOpen) => { if (!isOpen) setSuspendedUser(null); }}
      title="Send a suspension notice?"
      description={`${suspendedUser?.username} is suspended. You can send them a message that explains why.`}
      confirmLabel="Write Message"
      onConfirm={() => {
        if (suspendedUser) {
          setComposerPrefill(suspensionTemplate(suspendedUser.suspendedUntil));
          setComposerTarget({
            broadcast: false,
            recipients: [{ id: userIdOf(suspendedUser), username: usernameOf(suspendedUser) }],
          });
        }
        setSuspendedUser(null);
      }}
      onCancel={() => setSuspendedUser(null)}
    />

    <ConfirmDialog
      open={pendingAvatarRemoval !== null}
      onOpenChange={(isOpen) => { if (!isOpen) setPendingAvatarRemoval(null); }}
      title="Remove this profile image?"
      description={`${pendingAvatarRemoval ? usernameOf(pendingAvatarRemoval) : ''} will show their initial instead. They can upload a new image at any time. The “Log” tab records this.`}
      confirmLabel="Remove"
      onConfirm={() => {
        if (pendingAvatarRemoval) removeAvatar(pendingAvatarRemoval);
        setPendingAvatarRemoval(null);
      }}
      onCancel={() => setPendingAvatarRemoval(null)}
    />

    <ConfirmDialog
      open={avatarRemovedFrom !== null}
      onOpenChange={(isOpen) => { if (!isOpen) setAvatarRemovedFrom(null); }}
      title="Send a notice?"
      description={`${avatarRemovedFrom ? usernameOf(avatarRemovedFrom) : ''} no longer has a profile image. You can send them a message that explains why.`}
      confirmLabel="Write Message"
      onConfirm={() => {
        if (avatarRemovedFrom) {
          setComposerPrefill({ ...AVATAR_REMOVAL_TEMPLATE });
          setComposerTarget({
            broadcast: false,
            recipients: [{ id: userIdOf(avatarRemovedFrom), username: usernameOf(avatarRemovedFrom) }],
          });
        }
        setAvatarRemovedFrom(null);
      }}
      onCancel={() => setAvatarRemovedFrom(null)}
    />
    </>
  );
}
