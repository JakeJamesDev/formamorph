import { useState, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { i18n } from "@/i18n/instance";
import { toastError } from "@/lib/linkToast";
import { Dialog, DialogContent, DialogHeader, DialogTitle, dialogTitleControl, dialogTitleRow } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import IndeterminateProgress from "@/components/ui/indeterminate-progress";
import { CalendarClock, Columns2, RectangleVertical, Pencil, Heart, HeartOff, Pin, PinOff, Trash2, X, Flag, EyeOff, Check, Play } from "lucide-react";
import { PinnedMark } from "@/components/community/PinnedMark";
import { SupporterUntilMark } from "@/components/community/SupporterUntilMark";
import { canHaveEndDate } from "@/lib/supporterEndDate";
import { SupporterListingButton, SupporterNeedsVersion } from "@/components/community/SupporterListingButton";
import { isSupporterOnly } from "@/lib/supporterListingAction";
import { NeedsVersion } from "@/components/NeedsVersion";
import { listingNeed, offeredState, requiredSourceNeed } from "@/lib/listingFormat";
import { isPinned } from "@/lib/pinning";
import { WorldIcon } from '@/lib/elementIcons';
import { ActionIcon } from "@/lib/actionIcons";
import { THUMB_FRAME, thumbAspectFor, thumbFit, type ThumbAspect } from "@/lib/thumbAspect";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { MarkdownRenderer } from "@/components/game/MarkdownRenderer";
import { openFeedbackThread } from "@/lib/feedbackOpener";
import { APP_FEEDBACK_LINK_PLACE, FeedbackLinkContext, FeedbackMarkdown } from "@/components/menu/FeedbackMarkdown";
import type { FeedbackLinkPlace } from "@/lib/feedbackLinks";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import PromptField from "@/components/prompt/PromptField";
import { FeedbackPreview } from "@/components/menu/FeedbackPreview";
import { FeedbackSuggestPlugin } from "@/components/menu/FeedbackSuggestPlugin";
import { plainVocabulary } from "@/lib/chipVocabulary";
import { canModerate, isAdmin, isStaff, type Role } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { useCachedThumbnail } from "@/lib/useCachedThumbnail";
import { WorldDetailsColumn, DetailTags, DateTimeText, splitColumnClasses, type WorldRecord } from "@/components/WorldDetails";
import { formatServerDateTime } from "@/lib/serverDate";
import { type DownloadState } from "@/lib/downloadState";
import { kindOf, kindHasMorphArt, kindHasThumbnail, listingAppVersion, listingModels, showsMorphArt, type CatalogKind } from "@/lib/catalogKinds";
import { KindArt } from "@/components/community/KindArt";
import { EntityPlaceholderArt } from "@/components/EntityPlaceholderArt";
import { CHIP_BASE } from "@/components/Chip";
import { componentKind } from "@/lib/worldDependencies";
import { associationGroups } from "@/lib/listingAssociations";
import { ListingCompatibleWorlds } from "@/components/community/ListingCompatibleWorlds";
import { API_BASE_URL } from "@/lib/apiBase";
import WorldStorageService, { type ListingDetails } from "@/services/WorldStorageService";
import { COMMENTS_PAGE, loadListingDetails, takePrefetchedComments, type CommentsPage } from "@/lib/listingDetailsLoader";
import { UserAvatar } from "@/components/UserAvatar";
import { UserName } from "@/components/UserName";
import { LikeButton } from "@/components/community/LikeButton";
import { likeCountOf } from "@/lib/likeCount";
import { LikersDialog } from "@/components/community/LikersDialog";
import { ReportDialog, type ReportTarget } from "@/components/community/ReportDialog";
import { useReportsEnabled } from "@/lib/useReportsEnabled";
import { ChangelogPanel } from "@/components/community/ChangelogPanel";
import { defaultChangelogTab, defaultTabForCount, type ChangelogEntry, type ChangelogTab } from "@/lib/listingChangelog";
import { Skeleton } from "@/components/ui/skeleton";
import { WorldActionButton } from "@/components/WorldActionButton";
import { DownloadLinkedContent } from "@/components/community/DownloadLinkedContent";
import { useWorldDownloadPlan } from "@/lib/useWorldDownloadPlan";
import { useMountedRef } from "@/lib/useMountedRef";
import type { DownloadPlan } from "@/lib/useDownloadCoordinator";
import { PlaceBadges } from "@/components/PlaceBadges";
import { ModerationMarker } from "@/components/community/ModerationMarker";
import { LikesMarker } from "@/components/community/LikesMarker";
import { likesMarkerOf } from "@/lib/likesMarker";
import type { LikesMarkerReason } from "@/types";
import { PendingUpdateSection } from "@/components/community/PendingUpdateSection";
import { heldChangelogEntries, type PendingUpdate } from "@/lib/listingModeration";
import { placementsBy } from "@/lib/contests";
import { Tip } from "@/components/ui/tooltip";
import { Hint, Meta } from "@/components/ui/typography";
import { VrmFileDetails } from "@/components/VrmFileDetails";
import type { ListingVisibility } from "@/lib/publishLinks";
import type { WorldAssociation } from "@/lib/compatibleWorlds";
import type { ServerEvent, VrmLicense } from "@/types";
import type { CommunityBrowserCapabilities } from '@/lib/communityBrowserCapabilities';
import { mayPressHeart } from '@/lib/anonymousLikes';

interface RemoteWorldDetailsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The selected remote world, or null when nothing is chosen. */
  world: WorldRecord | null;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  isAuthenticated: boolean;
  openImageViewer: (src: string | undefined, alt: string | undefined) => void;
  downloadStateForWorld: (world: WorldRecord) => DownloadState;
  downloadProgress: Record<string, number>;
  onContextualDownload?: (world: WorldRecord, state: DownloadState, plan?: DownloadPlan) => void;
  onDeviceDownload?: (world: WorldRecord) => void;
  /** Which mutable app actions this shell exposes. */
  capabilities?: Pick<CommunityBrowserCapabilities, 'localLibrary' | 'deviceDownloads' | 'likes' | 'comments' | 'moderation' | 'reports' | 'commentLinkPlace'>;
  /** Who is reading, so the heart is a control only for somebody who could press it. */
  currentUser?: WorldRecord | null;
  /** Records a like. Absent leaves the heart a plain count. */
  onLike?: (world: WorldRecord, liked: boolean) => Promise<void>;
  /** Starts authentication for a guest Like without mutating the listing. */
  onGuestLike?: (world: WorldRecord) => void;
  /** Whether this shell takes a signed-out reader's like at all. Off sends them to `onGuestLike`. */
  guestLikes?: boolean;
  /** Whether the server takes one right now. Off still lets a filled heart clear. */
  serverTakesLikes?: boolean;
  /** Reports what this listing's response said about guest likes, which is the fresher answer. */
  onAnonymousLikes?: (on: boolean) => void;
  /** The contest archive the browser already fetched, so a placement is badged here as on its card. */
  contests?: ServerEvent[];
  /** Opens a contest this listing placed in, from its place chip. */
  onOpenContest?: (contestId: string) => void;
  /** Records a new like count after a staff removal, so the card behind this modal agrees. */
  onLikesChanged?: (world: WorldRecord, likes: number) => void;
  /** Records the Likes Marker reasons read after a staff removal, so the card behind this modal agrees. */
  onMarkerChanged?: (world: WorldRecord, reasons: LikesMarkerReason[]) => void;
  /** Called when this reader's write starts or drops the listing's pending update. */
  onPendingUpdateChange?: (world: WorldRecord, pending: boolean) => void;
  /** Pins the listing, or unpins it when it is pinned. Staff only. */
  onTogglePin?: (world: WorldRecord) => void;
  /** Marks the listing Supporter-only, or clears the mark. Staff only. */
  onToggleSupporterOnly?: (world: WorldRecord) => void;
  /** Opens the end-date editor of a Supporter-only listing. Admins only. */
  onEditSupporterEnd?: (world: WorldRecord) => void;
  /** DEV only: raise the likers dialog as soon as the modal opens, for the dev route. */
  openLikersOnMount?: boolean;
  /** A read-only action supplied by the surface that opened this listing. */
  detailsAction?: ReactNode;
  /** Opens another listing in place of this one, for the worlds a component names. Absent leaves those
   *  worlds plain names, which is what a surface with only one listing to show wants. */
  onOpenListing?: (listing: { id: string; kind: CatalogKind }) => void;
  /** Selects this prompt listing's downloaded preset. Absent until the preset is downloaded. */
  presetUse?: { active: boolean; onUse: () => void } | null;
}

/** The same cap a feedback comment carries, so the two comment boxes hold the same amount. */
const COMMENT_MAX = 4000;

/** A count the catalog row carries, or undefined against a server that predates the field. */
const rowCount = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;

/** Whether the Changelog panel has something to open: a known entry count above zero, or the author's own. */
const hasChangelog = (count: number | undefined, own: boolean): boolean =>
  count !== undefined && (count > 0 || own);

/** The most placeholder rows the Changelog panel holds while its entries load. */
const CHANGELOG_PLACEHOLDERS = 3;

const APP_DETAILS_CAPABILITIES: Pick<CommunityBrowserCapabilities, 'localLibrary' | 'deviceDownloads' | 'likes' | 'comments' | 'moderation' | 'reports'> = {
  localLibrary: true, deviceDownloads: false, likes: true, comments: true, moderation: true, reports: true,
};

/** The window's sentences that name the listing's kind, one whole sentence per kind. */
function kindLines(t: TFunction<'shared'>, kind: CatalogKind) {
  switch (kind) {
    case 'world': return {
      get title() { return t(($) => $.shared.community.details.kinds.world.title); },
      get download() { return t(($) => $.shared.community.details.kinds.world.download); },
      get redownload() { return t(($) => $.shared.community.details.kinds.world.redownload); },
      get unlisted() { return t(($) => $.shared.community.details.kinds.world.unlisted); },
      get report() { return t(($) => $.shared.community.details.kinds.world.report); },
    };
    case 'entity': return {
      get title() { return t(($) => $.shared.community.details.kinds.entity.title); },
      get download() { return t(($) => $.shared.community.details.kinds.entity.download); },
      get redownload() { return t(($) => $.shared.community.details.kinds.entity.redownload); },
      get unlisted() { return t(($) => $.shared.community.details.kinds.entity.unlisted); },
      get report() { return t(($) => $.shared.community.details.kinds.entity.report); },
    };
    case 'dictionary': return {
      get title() { return t(($) => $.shared.community.details.kinds.dictionary.title); },
      get download() { return t(($) => $.shared.community.details.kinds.dictionary.download); },
      get redownload() { return t(($) => $.shared.community.details.kinds.dictionary.redownload); },
      get unlisted() { return t(($) => $.shared.community.details.kinds.dictionary.unlisted); },
      get report() { return t(($) => $.shared.community.details.kinds.dictionary.report); },
    };
    case 'model': return {
      get title() { return t(($) => $.shared.community.details.kinds.model.title); },
      get download() { return t(($) => $.shared.community.details.kinds.model.download); },
      get redownload() { return t(($) => $.shared.community.details.kinds.model.redownload); },
      get unlisted() { return t(($) => $.shared.community.details.kinds.model.unlisted); },
      get report() { return t(($) => $.shared.community.details.kinds.model.report); },
    };
    case 'prompt': return {
      get title() { return t(($) => $.shared.community.details.kinds.prompt.title); },
      get download() { return t(($) => $.shared.community.details.kinds.prompt.download); },
      get redownload() { return t(($) => $.shared.community.details.kinds.prompt.redownload); },
      get unlisted() { return t(($) => $.shared.community.details.kinds.prompt.unlisted); },
      get report() { return t(($) => $.shared.community.details.kinds.prompt.report); },
    };
    case 'mascot': return {
      get title() { return t(($) => $.shared.community.details.kinds.mascot.title); },
      get download() { return t(($) => $.shared.community.details.kinds.mascot.download); },
      get redownload() { return t(($) => $.shared.community.details.kinds.mascot.redownload); },
      get unlisted() { return t(($) => $.shared.community.details.kinds.mascot.unlisted); },
      get report() { return t(($) => $.shared.community.details.kinds.mascot.report); },
    };
  }
}

/** The remote-world details modal: metadata + download action (left) and comments (right). Owns its own
 *  comment state/paging; download state is supplied by the parent's download coordinator via props. */
export function RemoteWorldDetailsModal({
  open, onOpenChange, world, collapsed, onToggleCollapsed,
  isAuthenticated, openImageViewer, downloadStateForWorld, downloadProgress, onContextualDownload, onDeviceDownload,
  currentUser, onLike, onGuestLike, guestLikes = false, serverTakesLikes = false, onAnonymousLikes,
  contests = [], onOpenContest, onLikesChanged, onMarkerChanged, onPendingUpdateChange, onTogglePin, onToggleSupporterOnly, onEditSupporterEnd, openLikersOnMount = false,
  capabilities = APP_DETAILS_CAPABILITIES,
  detailsAction, onOpenListing, presetUse,
}: RemoteWorldDetailsModalProps) {
  const { t } = useTranslation('shared');
  const [comments, setComments] = useState<WorldRecord[]>([]);
  const [commentsTotal, setCommentsTotal] = useState(0);
  const [commentsShown, setCommentsShown] = useState(COMMENTS_PAGE);
  const [commentsHasMore, setCommentsHasMore] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  // Which listing the comments fetch last settled for, keyed so a previous listing's answer never reads
  // as this one's.
  const [commentsSettledFor, setCommentsSettledFor] = useState<string | null>(null);
  // Which listing's last comments read failed, so its placeholders stop without claiming none exist.
  const [commentsFailedFor, setCommentsFailedFor] = useState<string | null>(null);
  // Whether the listing details request has settled, answered or failed. Either way the row's entry
  // count stops speaking: the answer, or its absence, is the authority.
  const [detailsSettled, setDetailsSettled] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  // The comment being rewritten, and its draft text. Only one is open at a time.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  // Null until the listing has been read, and null forever against a server that has never heard of
  // changelogs — which is what keeps the whole feature invisible rather than broken on an old deploy.
  const [changelog, setChangelog] = useState<ChangelogEntry[] | null>(null);
  // An Avatar's own license terms, read from the file at publish. Undefined for every other kind, and
  // against a server that predates the field.
  const [modelLicense, setModelLicense] = useState<VrmLicense | undefined>(undefined);
  // What worlds this component is offered for, and whether it is in the catalog at all. Both are absent
  // against a server that predates them, which leaves their surfaces off rather than wrong.
  const [associations, setAssociations] = useState<WorldAssociation[] | undefined>(undefined);
  const [listingVisibility, setListingVisibility] = useState<ListingVisibility | undefined>(undefined);
  // The format the listing read answered with, which outranks the catalog row's. A cached read never sets it.
  const [freshFormat, setFreshFormat] = useState<{ format: number; minVersion?: string } | undefined>(undefined);
  // The author's waiting update as the listing read says, undefined until it answers.
  const [pendingUpdate, setPendingUpdate] = useState<PendingUpdate | null | undefined>(undefined);
  const [tab, setTab] = useState<ChangelogTab>('comments');
  // What the report dialog is aimed at, or null when it is closed. One dialog for both the listing and
  // any comment on it — they differ only in what they point at.
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  // Whether the likers list is up. Staff only; nothing else can raise it.
  const [showLikers, setShowLikers] = useState(false);
  // Whether the likers list was opened from the Likes Marker, which lands it on the audit.
  const [auditLikers, setAuditLikers] = useState(false);
  const [freshLikesMarker, setFreshLikesMarker] = useState<LikesMarkerReason[] | undefined>(undefined);
  // The listing on screen, for a marker read that lands after the modal moved to another one.
  const shownListing = useRef<string | null>(null);
  shownListing.current = world ? String(world._id || world.id) : null;

  // What this world requires and what it is offered as an add-on, read only while the listing is open.
  const downloadPlan = useWorldDownloadPlan(world, open && capabilities.localLibrary);

  // Only a component is offered for worlds, so a world's own listing never draws the section — whatever
  // an older payload happens to carry under the field.
  const listingComponentKind = world ? componentKind(world) : null;

  // The catalog row answers at once and the listing read corrects it, so the marker does not appear a
  // beat after the rest of the window.
  const unlisted = (listingVisibility ?? world?.visibility) === 'unlisted';

  const listingKey = world ? String(world._id || world.id) : null;

  // What the catalog row already says, so the tab state and the comments header are right on the first
  // frame. The answers below correct them. Undefined changelog count: an older server, state unknown.
  const seededChangelog = rowCount(world?.changelog_count);
  const seededComments = rowCount(world?.comment_count) ?? 0;
  const commentsAnswered = commentsSettledFor !== null && commentsSettledFor === listingKey;
  const commentsCount = commentsAnswered ? commentsTotal : seededComments;
  const commentsFailed = commentsFailedFor !== null && commentsFailedFor === listingKey;

  // Off entirely for a signed-out reader and against a server without the feature, so no surface here
  // ever offers an action that would be refused.
  const reportFeatureEnabled = useReportsEnabled(isAuthenticated && open);
  const reportsEnabled = capabilities.reports && reportFeatureEnabled;

  const plainVocab = useMemo(() => plainVocabulary(), []);
  const commentLinkPlace = useMemo<FeedbackLinkPlace>(() => capabilities.commentLinkPlace ?? {
    ...APP_FEEDBACK_LINK_PLACE,
    // The focused chip gets focus back when the dialog closes.
    openThread: (number) => openFeedbackThread(number, document.activeElement instanceof HTMLElement ? document.activeElement : null),
    threadOpensAbove: true,
    // The link grammar admits only the catalog's listing kinds, so the server's kind string is one of them.
    openListing: onOpenListing && (({ kind, id }) => onOpenListing({ kind: kind as CatalogKind, id })),
  }, [capabilities.commentLinkPlace, onOpenListing]);

  // Token each comments fetch so a slow response for a since-closed world can't land in a different world's
  // modal: opening world B fires a newer request, and world A's late result is discarded.
  const commentsReqRef = useRef(0);

  /** The same guard for the changelog fetch, which races the same way. */
  const changelogReqRef = useRef(0);

  /** Whether the reader picked a tab in this open; a late default never overrides a pick. */
  const tabPickedRef = useRef(false);

  // Neither request id survives an unmount: a modal closed with the app still holds the newest id, so
  // the late answer passes its own guard and sets state on a tree that is gone.
  const mountedRef = useMountedRef();

  /**
   * Read the first `wanted` comments — the whole window on screen, not the next page of it.
   *
   * Asking for one page at a time by number would skip a comment as soon as one had been deleted: the
   * rows below it shift up by one, and the next page starts past the row that moved into it.
   * `prefetched` is a first page already on its way, read in place of a request of its own.
   */
  const loadComments = async (worldId: string, wanted = COMMENTS_PAGE, prefetched: Promise<CommentsPage> | null = null) => {
    const reqId = ++commentsReqRef.current;
    const current = () => mountedRef.current && reqId === commentsReqRef.current;
    setCommentsLoading(true);
    let res: CommentsPage;
    try {
      res = await (prefetched ?? WorldStorageService.fetchComments(worldId, 1, wanted));
      if (res.success === false) throw new Error('error' in res ? res.error : undefined);
    } catch (error) {
      if (!current()) return;
      // A failed read leaves the count and rows in hand; it never reads as a listing with no comments.
      setCommentsLoading(false);
      setCommentsFailedFor(worldId);
      toastError(error, i18n.t(($) => $.shared.community.details.loadCommentsFailed));
      return;
    }
    if (!current()) return; // superseded by a newer world's fetch
    setCommentsLoading(false);
    setCommentsTotal(res.total);
    setCommentsHasMore(!!res.pagination?.next);
    setCommentsShown(wanted);
    setComments(res.data);
    setCommentsSettledFor(worldId);
    setCommentsFailedFor(null);
  };

  const handlePostComment = async () => {
    if (!world || !commentText.trim()) return;
    setPostingComment(true);
    try {
      const created = await WorldStorageService.postComment(
        world._id || world.id,
        commentText.trim(),
      );
      setComments((prev) => [created, ...prev]);
      setCommentsTotal((n) => n + 1);
      setCommentText('');
    } catch (error) {
      toastError(error, i18n.t(($) => $.shared.community.details.postCommentFailed));
    } finally {
      setPostingComment(false);
    }
  };

  const handleSaveEdit = async () => {
    const next = editDraft.trim();
    if (!editingId || !next) return;

    setSavingEdit(true);
    try {
      const updated = await WorldStorageService.updateComment(editingId, next);
      // Written in from the server's answer rather than from the draft, so the edited marker and the
      // stored text are the same ones the next reader will get.
      setComments((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setEditingId(null);
    } catch (error) {
      toastError(error, i18n.t(($) => $.shared.community.details.saveCommentFailed));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await WorldStorageService.deleteComment(commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setCommentsTotal((n) => Math.max(0, n - 1));
      // The edit box would otherwise stay open over a comment that no longer exists.
      if (editingId === commentId) setEditingId(null);
    } catch (error) {
      toastError(error, i18n.t(($) => $.shared.community.details.deleteCommentFailed));
    }
  };

  /**
   * Read what only an open listing shows — its changelog and, for an Avatar, its license terms — and
   * decide which panel this reader arrives on. Details cached from a past open show first; the fresh
   * answer replaces them, and a request that gets no answer leaves them standing.
   *
   * Tokened like the comments fetch, and for the same reason: a slow answer for a since-closed world must
   * not land in a different world's modal.
   */
  const showListingDetails = async (worldId: string, forWorld: WorldRecord) => {
    const reqId = ++changelogReqRef.current;
    const current = () => mountedRef.current && reqId === changelogReqRef.current;

    const applyAside = (details: ListingDetails | null) => {
      setModelLicense(details?.modelLicense);
      setAssociations(details?.compatibleWorlds);
      setListingVisibility(details?.visibility);
      setPendingUpdate(details?.pendingUpdate);
    };
    const apply = (details: ListingDetails | null) => {
      const entries = details?.changelog ?? null;
      applyAside(details);
      setChangelog(entries);
      setDetailsSettled(true);
      if (!tabPickedRef.current) setTab(defaultChangelogTab(entries, downloadStateForWorld(forWorld)));
    };

    const load = loadListingDetails(worldId);
    const cached = await load.cached;
    if (!current()) return;
    // The catalog row is revalidated each open, and a disk entry can be visits old: a cached changelog
    // that disagrees with the row's count waits for the fresh answer instead of moving the tab.
    const rowEntries = rowCount(forWorld.changelog_count);
    const cachedAgrees = rowEntries === undefined || cached?.changelog?.length === rowEntries;
    if (cached) (cachedAgrees ? apply : applyAside)(cached);

    const fresh = await load.fresh;
    if (!current()) return;
    if (fresh.status === 'ok') {
      // The fresher answer about the setting: this response was read now, and the catalog may be a visit
      // old. Cached details and a failed request say nothing about it, so nothing is reported.
      onAnonymousLikes?.(fresh.details.anonymousLikes);
      // Read now, never from the disk cache: a marker clears when the likes behind it age out.
      setFreshLikesMarker(fresh.details.likesMarker);
      setFreshFormat(fresh.details.format === undefined ? undefined : { format: fresh.details.format, minVersion: fresh.details.minVersion });
      apply(fresh.details);
    } else if (fresh.status === 'gone' || !cached) {
      apply(null);
    } else if (!cachedAgrees) {
      // No answer is coming, so the cached details are the best there is.
      apply(cached);
    }
  };

  // Reset before the first paint, so the window opens on the catalog row's tab and count rather than a
  // frame of the previous listing's.
  useLayoutEffect(() => {
    if (open && world) {
      setComments([]);
      setCommentsTotal(0);
      setCommentsSettledFor(null);
      setCommentsFailedFor(null);
      setDetailsSettled(false);
      setCommentText('');
      setEditingId(null);
      setPendingDelete(null);
      // Cleared rather than left standing: the previous world's history must not show under this one's
      // name for the frames before the fetch answers.
      setChangelog(null);
      setModelLicense(undefined);
      setAssociations(undefined);
      setListingVisibility(undefined);
      setFreshFormat(undefined);
      setPendingUpdate(undefined);
      setFreshLikesMarker(undefined);
      tabPickedRef.current = false;
      setTab(seededChangelog === undefined ? 'comments' : defaultTabForCount(seededChangelog, downloadStateForWorld(world)));
      setReportTarget(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resets once per listing opened, not per prop change
  }, [open, world?._id, world?.id]);

  // Fetch comments and the changelog whenever the detail modal opens for a world.
  useEffect(() => {
    if (open && world) {
      const worldId = world._id || world.id;
      loadComments(worldId, COMMENTS_PAGE, takePrefetchedComments(worldId));
      void showListingDetails(worldId, world);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads once per listing opened, not per prop change
  }, [open, world?._id, world?.id]);

  // A kind with no cover art, and an entity or Avatar drawn as Morph art, never ask for the server's stand-in file.
  const hasArt = world ? kindHasThumbnail(kindOf(world)) : false;
  const flagged = world ? showsMorphArt(world) : false;
  const thumbFile = hasArt && !flagged ? world?.thumbnail_file : undefined;
  const thumbUrl = thumbFile
    ? `${API_BASE_URL}/thumbnails/${thumbFile}`
    : (hasArt && !flagged && world?.thumbnail) || '';
  // An entity or Avatar with no picture at all draws it too, as its card does.
  const showMorphArt = flagged || (world ? kindHasMorphArt(kindOf(world)) && !thumbUrl : false);
  // Tall art sits beside the author and counts, as on the split card.
  const aspect: ThumbAspect = world ? thumbAspectFor(kindOf(world)) : 'landscape';
  const portrait = aspect === 'portrait';
  const models = world ? listingModels(world) : [];
  const madeFor = world ? listingAppVersion(world) : null;
  // Resolve through the same blob cache the card thumbnails use.
  const { src: thumbSrc, onError: onThumbError, onLoad: onThumbLoad } = useCachedThumbnail(thumbFile, thumbUrl, world?.updated_at);

  // Matched on either id or name, the same pair the card uses — a catalog row and the signed-in user come
  // from different endpoints and have disagreed on which one is populated before.
  const isOwnListing = Boolean(
    world?.author && currentUser &&
    (world.author.id === currentUser.id || world.author.username === currentUser.username)
  );

  // The listing as this reader's own writes left it, so the marker follows a discard or a held entry.
  const markedListing = world && pendingUpdate !== undefined
    ? { ...world, has_pending_update: pendingUpdate !== null, pending_update: pendingUpdate }
    : world;

  const changePendingUpdate = (next: PendingUpdate | null) => {
    setPendingUpdate(next);
    if (world) onPendingUpdateChange?.(world, next !== null);
  };

  // Who liked something is a moderation surface, not a social one: an author does not get it on their
  // own listing, and nothing on screen tells anybody else it exists.
  const canSeeLikers = capabilities.moderation && isStaff(currentUser);
  // The single-listing answer is newer than the catalog row it was opened from, so it wins once it lands.
  const likesMarkerReasons = freshLikesMarker ?? likesMarkerOf(world);

  // The row's count says so at open; the details answer, once it lands, is the authority.
  const changelogUsable = hasChangelog(changelog ? changelog.length : detailsSettled ? undefined : seededChangelog, isOwnListing);
  // A pick of a panel that is not there shows Comments, rather than a window waiting on entries.
  const shownTab: ChangelogTab = tab === 'changelog' && !changelogUsable ? 'comments' : tab;

  // An offer the world's author turned away is the component author's business and the staff's. The
  // server already withholds it from everybody else; this decides it again rather than trusting a row
  // that arrived.
  const worldGroups = useMemo(
    () => associationGroups(associations, isOwnListing || isStaff(currentUser)),
    [associations, isOwnListing, currentUser],
  );

  // The modal outlives the listing it is showing — it stays mounted while the catalog is browsed — so a
  // likers list left open would reopen itself over whichever listing came next, unasked.
  useEffect(() => {
    setShowLikers(false);
    setAuditLikers(false);
  }, [open, listingKey]);

  // DEV: `#dev?modal=likers` lands on the likers list without clicking through the catalog first. Runs
  // after the reset above, which is what keeps the route working rather than being undone by it.
  useEffect(() => {
    if (import.meta.env.DEV && open && openLikersOnMount && canSeeLikers) setShowLikers(true);
  }, [open, listingKey, openLikersOnMount, canSeeLikers]);

  /** Whether the reader wrote this comment. Only they may rewrite it, with no deadline on it. */
  const isOwnComment = (comment: WorldRecord) =>
    Boolean(currentUser && comment.author?.id && comment.author.id === currentUser.id);

  /**
   * Whether to offer the bin: the commenter, the author of the listing it sits on, or staff who may
   * reach the commenter. The server decides the same thing again; this only keeps off screen a control
   * that would be refused. A comment's author carries `role` (null for an ordinary account), which is
   * what the shared helper reads as an account type.
   */
  const mayDelete = (comment: WorldRecord) =>
    isOwnComment(comment) || isOwnListing ||
    canModerate(currentUser, { id: comment.author?.id, accountType: comment.author?.role ?? ('normal' satisfies Role) });

  // Click opens the pan/zoom viewer on the resolved src. No tip without a picture: the tip is the whole
  // hint that it opens.
  const art = world && (
    <Tip tip={thumbSrc ? t(($) => $.shared.community.details.clickToEnlarge) : undefined} labelsChild={false}>
      <div
        className={cn(
          "relative w-full rounded-lg overflow-hidden",
          THUMB_FRAME[aspect],
          thumbSrc && "cursor-zoom-in",
        )}
        onClick={() => thumbSrc && openImageViewer(thumbSrc, world.name)}
      >
        {thumbSrc ? (
          <img
            src={thumbSrc}
            onError={onThumbError}
            onLoad={onThumbLoad}
            alt={world.name}
            className={cn("absolute top-0 left-0 w-full h-full", thumbFit(aspect))}
          />
        ) : !hasArt ? (
          <KindArt kind={kindOf(world)} className="absolute top-0 left-0" iconClassName="h-16 w-16" />
        ) : showMorphArt ? (
          <EntityPlaceholderArt id={String(world._id || world.id)} name={world.name ?? ''} className="absolute inset-0" />
        ) : (
          <div className="absolute top-0 left-0 w-full h-full flex items-center justify-center bg-muted text-muted-foreground">
            <WorldIcon className="h-16 w-16" />
          </div>
        )}
      </div>
    </Tip>
  );

  // Shown only where the shell installs; the website's downloads are files.
  const installs = capabilities.localLibrary && Boolean(onContextualDownload);
  const need = world && installs
    ? listingNeed(freshFormat === undefined ? world : { ...world, format: freshFormat.format, min_version: freshFormat.minVersion })
      ?? requiredSourceNeed(world, downloadPlan.dependencies)
    : undefined;
  const supporter = world && {
    world, kind: kindOf(world), signedIn: isAuthenticated, downloadState: downloadStateForWorld(world),
  };
  const needLine = need && <NeedsVersion kind={need.kind} format={need.format} minVersion={need.minVersion} subject={need.subject} unnamedSource={need.unnamedSource} inline />;
  // Drawn after the whole action block, so no button moves for it.
  const needState = world && needLine && (isSupporterOnly(world) && supporter
    ? <SupporterNeedsVersion {...supporter}>{needLine}</SupporterNeedsVersion>
    : needLine);

  const actions = world && (() => {
    // A Supporter-only listing has no plain download; the in-app shell gets Install, Patreon or Sign In.
    if (isSupporterOnly(world)) {
      return capabilities.localLibrary && onContextualDownload
        ? <SupporterListingButton
          world={world} kind={kindOf(world)} signedIn={isAuthenticated} onSignIn={onGuestLike} variant="details"
          downloadState={downloadStateForWorld(world)} need={need}
          onDownload={(target, state) => onContextualDownload(target, state, downloadPlan.plan)}
        />
        : null;
    }
    // Mirror the contextual card button (none/refresh/update), icon and all.
    const dlState = offeredState(downloadStateForWorld(world), need);
    const progress = downloadProgress[world._id || world.id];
    // While downloading, swap the button for a status bar (-1 ⇒ size unknown).
    if ((capabilities.localLibrary || capabilities.deviceDownloads) && progress !== undefined) {
      return progress < 0
        ? <IndeterminateProgress />
        : <Progress value={progress * 100} className="h-2" />;
    }
    const lines = kindLines(t, kindOf(world));
    const [Icon, label] = dlState === 'update'
      ? [ActionIcon.cloudUpdate, t(($) => $.shared.community.details.updateAvailable)] as const
      : dlState === 'refresh'
        ? [ActionIcon.cloudRefresh, lines.redownload] as const
        : [ActionIcon.cloudDownload, lines.download] as const;
    // What this press installs beyond the world itself, so the count answers the review
    // above it rather than making the player add it up.
    const buttonText = downloadPlan.count
      ? t(($) => $.shared.community.details.withExtras, { label, count: downloadPlan.count })
      : label;
    const download = (
      <WorldActionButton
        tone="sky"
        disabled={Boolean(need)}
        onClick={() => onContextualDownload?.(world, dlState, downloadPlan.plan)}
      >
        <Icon className="mr-2 h-4 w-4" /> {buttonText}
      </WorldActionButton>
    );
    return capabilities.localLibrary && onContextualDownload ? (
      presetUse ? (
        <div className="space-y-2">
          {download}
          <WorldActionButton tone="amberSoft" disabled={presetUse.active} onClick={presetUse.onUse}>
            {presetUse.active
              ? <><Check className="mr-2 h-4 w-4" /> {t(($) => $.shared.community.details.presetInUse)}</>
              : <><Play className="mr-2 h-4 w-4" /> {t(($) => $.shared.community.details.useThisPreset)}</>}
          </WorldActionButton>
        </div>
      ) : download
    ) : capabilities.deviceDownloads && onDeviceDownload ? (
      <WorldActionButton tone="sky" onClick={() => onDeviceDownload(world)}>
        <ActionIcon.cloudDownload className="mr-2 h-4 w-4" /> {lines.download}
      </WorldActionButton>
    ) : null;
  })();

  const authorCell = world && (
    <>
      <h3 className="text-helper font-semibold text-muted-foreground">{t(($) => $.shared.community.details.author)}</h3>
      <p className="flex items-center gap-2 min-w-0">
        <UserAvatar username={world.author?.username} avatarUrl={world.author?.avatarUrl} supporter={world.author?.supporter} size="sm" />
        <UserName userId={world.author?.id} username={world.author?.username} role={world.author?.role} supporter={world.author?.supporter} />
      </p>
    </>
  );

  const countCells = world && (
    <>
      <div>
        <h3 className="text-helper font-semibold text-muted-foreground">{t(($) => $.shared.community.details.downloads)}</h3>
        <p>{world.downloads || 0}</p>
      </div>

      <div>
        <h3 className="text-helper font-semibold text-muted-foreground">{t(($) => $.shared.community.details.likes)}</h3>
        <LikeButton
          count={likeCountOf(world)}
          liked={world.liked}
          size="md"
          // Static on your own listing, which the server refuses.
          onToggle={capabilities.likes && onLike && mayPressHeart({
            signedIn: isAuthenticated, ownListing: isOwnListing,
            guestLikes, serverTakesLikes, liked: world.liked,
          })
            ? (next) => onLike(world, next)
            : capabilities.likes && !isAuthenticated && onGuestLike ? async () => { onGuestLike(world); } : undefined}
          // Staff read the count as a way into who is behind it; everybody else keeps the
          // heart, and nothing on screen says a list exists.
          onOpenLikers={canSeeLikers ? () => setShowLikers(true) : undefined}
        />
      </div>

      <div>
        <h3 className="text-helper font-semibold text-muted-foreground">{t(($) => $.shared.community.details.created)}</h3>
        <p>{world.created_at ? <DateTimeText value={world.created_at} /> : t(($) => $.shared.community.details.unknown)}</p>
      </div>

      <div>
        <h3 className="text-helper font-semibold text-muted-foreground">{t(($) => $.shared.community.details.updated)}</h3>
        <p>{world.updated_at ? <DateTimeText value={world.updated_at} /> : t(($) => $.shared.community.details.unknown)}</p>
      </div>
    </>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className={cn("h-[85dvh] flex flex-col", collapsed ? "sm:max-w-[600px]" : "sm:max-w-[1200px]")}>
        <DialogHeader className="shrink-0">
          <div className={cn(dialogTitleRow, 'gap-2')}>
            <DialogTitle className="min-w-0 flex-1">
              {/* `leading-normal` overrides DialogTitle's `leading-none`, whose one-em line box crops
                  descenders under `truncate`'s overflow clip. */}
              <span className={cn('block truncate leading-normal', dialogTitleControl)}>{world?.name || kindLines(t, world ? kindOf(world) : 'world').title}</span>
            </DialogTitle>
            {detailsAction && <div className="shrink-0">{detailsAction}</div>}
            {world && onTogglePin && capabilities.moderation && isStaff(currentUser) && (
              <Tip
                // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): pin action
                tip={isPinned(world) ? "Remove it from the top of its section" : "Keep it at the top of its section"}
              >
                <Button variant="ghost" size="sm" className="shrink-0" onClick={() => onTogglePin(world)}>
                  {isPinned(world) ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                  {/* eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): pin action */}
                  {isPinned(world) ? 'Unpin' : 'Pin'}
                </Button>
              </Tip>
            )}
            {world && onEditSupporterEnd && isSupporterOnly(world) && canHaveEndDate(kindOf(world)) && capabilities.moderation && isAdmin(currentUser) && (
              <Tip
                // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): Supporter-only schedule action
                tip="Change when each tier gets it"
              >
                <Button variant="ghost" size="sm" className="shrink-0" onClick={() => onEditSupporterEnd(world)}>
                  <CalendarClock className="h-4 w-4" />
                  {/* eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): Supporter-only schedule action */}
                  {'Schedule'}
                </Button>
              </Tip>
            )}
            {world && onToggleSupporterOnly && capabilities.moderation && isAdmin(currentUser) && (
              <Tip
                // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): Supporter-only toggle
                tip={isSupporterOnly(world) ? "Let everyone download it" : "Limit the download to Supporters"}
              >
                <Button variant="ghost" size="sm" className="shrink-0" onClick={() => onToggleSupporterOnly(world)}>
                  {isSupporterOnly(world) ? <HeartOff className="h-4 w-4" /> : <Heart className="h-4 w-4" />}
                  {/* eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): Supporter-only toggle */}
                  {isSupporterOnly(world) ? 'Open to All' : 'Limit to Supporters'}
                </Button>
              </Tip>
            )}
            <Tip
              tip={collapsed
                ? t(($) => $.shared.community.details.expandColumns)
                : t(($) => $.shared.community.details.collapseColumns)}
            >
              <Button
                variant="ghost"
                size="icon"
                className="mr-8 shrink-0 hidden md:inline-flex"
                onClick={onToggleCollapsed}
              >
                {collapsed ? <Columns2 className="h-4 w-4" /> : <RectangleVertical className="h-4 w-4" />}
              </Button>
            </Tip>
          </div>
          {/* Under the title, as on the card: opening a winning card must not lose what the card said. */}
          {world && <PlaceBadges placements={placementsBy(world, contests)} className="mr-8" shine onSelect={onOpenContest} />}
          {world && <PinnedMark listing={world} className="mr-8" />}
          {world && <SupporterUntilMark listing={world} className="mr-8" />}
          {markedListing && <ModerationMarker listing={markedListing} showStaffQuarantine={false} className="mr-8" />}
          {canSeeLikers && likesMarkerReasons.length > 0 && (
            <LikesMarker reasons={likesMarkerReasons} onOpen={() => { setAuditLikers(true); setShowLikers(true); }} className="mr-8 w-auto self-start" />
          )}
        </DialogHeader>

        {world && (
          <div className={cn("mt-4", splitColumnClasses(collapsed).wrapper)}>
            {/* Left column: metadata */}
            <div className={splitColumnClasses(collapsed).left}>
              <WorldDetailsColumn
                description={world.description || ""}
                omitEmptyDescription={kindOf(world) === 'model'}
                tags={portrait ? undefined : world.tags}
                thumbnail={portrait ? (
                  <div className="space-y-2">
                  <div className="flex gap-4" data-layout="split">
                    <div className="w-2/5 shrink-0">{art}</div>
                    <div className="min-w-0 flex-1 flex flex-col gap-4 [container-type:inline-size]">
                      <div>{authorCell}</div>
                      <div className="grid grid-cols-1 gap-4 [@container(min-width:18rem)]:grid-cols-2">{countCells}</div>
                      {world.tags && <DetailTags tags={world.tags} />}
                      {/* Pinned to the art's bottom edge, where the card keeps its download. */}
                      {actions && <div className="mt-auto">{actions}</div>}
                    </div>
                  </div>
                  {/* Under the row, so the button keeps its pin to the art's bottom edge. */}
                  {needState}
                  </div>
                ) : art}
                actions={portrait ? null : needState ? <div className="space-y-2">{actions}{needState}</div> : actions}
                meta={
                  <div className="grid grid-cols-2 gap-4" data-testid="details-meta">
                    {/* Only its author and the staff ever open an unlisted listing, so it says plainly
                        what unlisted costs rather than badging a state nobody can act on. */}
                    {unlisted && (
                      <div className="col-span-2 rounded-md border border-warning/40 bg-warning/10 px-2 py-1 text-meta">
                        <p className="flex items-center gap-1 font-medium text-warning">
                          <EyeOff className="h-3 w-3 shrink-0" /> {t(($) => $.shared.community.details.unlisted)}
                        </p>
                        <p className="text-muted-foreground">{kindLines(t, kindOf(world)).unlisted}</p>
                      </div>
                    )}

                    {(isOwnListing || (capabilities.moderation && isStaff(currentUser))) && pendingUpdate && (
                      <div className="col-span-2">
                        <PendingUpdateSection
                          viewerIsAuthor={isOwnListing}
                          listingId={String(world._id || world.id)}
                          name={world.name}
                          update={pendingUpdate}
                          liveThumbnail={thumbUrl || undefined}
                          approvedChangelog={changelog}
                          onDiscarded={() => changePendingUpdate(null)}
                        />
                      </div>
                    )}

                    {/* Full width so the two counts below pair off on a row of their own — they are the
                        comparison the pair exists to make. */}
                    {!portrait && <div className="col-span-2">{authorCell}</div>}

                    {/* The models a prompt fits and the app version it was made for. */}
                    {(models.length > 0 || madeFor) && (
                      <div className="col-span-2">
                        {models.length > 0 && (
                          <>
                            <h3 className="text-helper font-semibold text-muted-foreground">{t(($) => $.shared.community.details.models)}</h3>
                            <div className="flex flex-wrap gap-2 mt-1">
                              {models.map((model) => (
                                <span key={model} className={cn(CHIP_BASE, "bg-secondary text-secondary-foreground")}>{model}</span>
                              ))}
                            </div>
                          </>
                        )}
                        {madeFor && (
                          <Meta as="p" className="mt-2">{t(($) => $.shared.community.details.madeFor, { version: madeFor })}</Meta>
                        )}
                      </div>
                    )}

                    {!portrait && countCells}

                    {/* What the file itself permits, read from it at publish. A downloader decides here
                        what they may do with an Avatar, before they take it. */}
                    {modelLicense && (
                      <div className="col-span-2">
                        <h3 className="text-helper font-semibold text-muted-foreground">{t(($) => $.shared.community.details.avatarFile)}</h3>
                        {modelLicense.title && <p className="text-meta">{modelLicense.title}</p>}
                        <VrmFileDetails license={modelLicense} />
                      </div>
                    )}

                    {/* Quiet, under everything the page is actually for. Never on your
                        own listing — reporting yourself is a way into the queue, not moderation. */}
                    {reportsEnabled && !isOwnListing && (
                      <div className="col-span-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1.5 text-muted-foreground hover:text-destructive"
                          onClick={() => setReportTarget({
                            kind: 'listing',
                            id: world._id || world.id,
                            name: world.name,
                            // The same word the button uses, so the dialog is visibly about this thing.
                            listingKind: kindOf(world),
                          })}
                        >
                          <Flag className="h-3.5 w-3.5" /> {kindLines(t, kindOf(world)).report}
                        </Button>
                      </div>
                    )}
                  </div>
                }
                // Below the tags, so a section that arrives with the details answer pushes nothing above it.
                after={
                  <>
                    {/* What the download installs beside the world, and what the player may add to it.
                        Absent for a world that follows nothing, and against a server without the routes. */}
                    {capabilities.localLibrary && <DownloadLinkedContent review={downloadPlan} />}

                    {/* Where a component fits, for a player deciding whether to take it. Each world is a
                        download of its own; this one installs the component and nothing else. */}
                    {listingComponentKind && (
                      <ListingCompatibleWorlds
                        groups={worldGroups}
                        kind={listingComponentKind}
                        {...(onOpenListing
                          ? { onOpenWorld: (worldId: string) => onOpenListing({ id: worldId, kind: 'world' }) }
                          : {})}
                      />
                    )}
                  </>
                }
              />
            </div>

            {/* Right column: the changelog and the comments, one at a time. */}
            <div className={cn(splitColumnClasses(collapsed).right, "space-y-3")}>
              {/* Always drawn, so the column never jumps. Changelog waits for entries; the author's own
                  listing opens it regardless, so the way to start a changelog is where it will appear. */}
              <ToggleGroup
                type="single"
                value={shownTab}
                // A single ToggleGroup clears its value when the active item is clicked again; one panel
                // is always shown, so an empty result is ignored rather than stored.
                onValueChange={(next) => {
                  // Pressing the active tab still counts as a pick, so a late default can't move it.
                  tabPickedRef.current = true;
                  if (next) setTab(next as ChangelogTab);
                }}
                className="w-full"
              >
                <ToggleGroupItem
                  value="changelog"
                  className="flex-1"
                  disabled={!changelogUsable}
                >
                  {t(($) => $.shared.community.details.changelogTab)}
                </ToggleGroupItem>
                <ToggleGroupItem value="comments" className="flex-1">{t(($) => $.shared.community.details.commentsTab)}</ToggleGroupItem>
              </ToggleGroup>

              {shownTab === 'changelog' && !changelog ? (
                // Opened on the row's word that entries exist; the details answer has them.
                <div className="space-y-3" data-testid="changelog-placeholder">
                  {Array.from({ length: Math.max(1, Math.min(seededChangelog ?? 1, CHANGELOG_PLACEHOLDERS)) }, (_, i) => (
                    <Skeleton key={i} className="h-16 w-full" />
                  ))}
                </div>
              ) : changelog && shownTab === 'changelog' ? (
                <ChangelogPanel
                  worldId={world._id || world.id}
                  entries={changelog}
                  onEntriesChange={setChangelog}
                  canEdit={isOwnListing}
                  held={isOwnListing ? heldChangelogEntries(pendingUpdate) : undefined}
                  pendingUpdate={pendingUpdate}
                  onPendingUpdateChange={changePendingUpdate}
                />
              ) : (
                <FeedbackLinkContext.Provider value={commentLinkPlace}>
              <h3 className="text-helper font-semibold text-muted-foreground">
                {t(($) => $.shared.community.details.commentsCount, { count: commentsCount })}
              </h3>

              {capabilities.comments && isAuthenticated ? (
                <div className="space-y-2 min-w-0">
                  <PromptField
                    value={commentText}
                    onChange={(next) => setCommentText(next.slice(0, COMMENT_MAX))}
                    vocabulary={plainVocab}
                    markdown
                    ariaLabel={t(($) => $.shared.community.details.comment)}
                    placeholder={t(($) => $.shared.community.details.writeComment)}
                    markdownPreview={FeedbackPreview}
                  >
                    <FeedbackSuggestPlugin threadTypes={null} />
                  </PromptField>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      disabled={postingComment || !commentText.trim()}
                      onClick={handlePostComment}
                    >
                      {postingComment
                        ? t(($) => $.shared.community.details.posting)
                        : t(($) => $.shared.community.details.postComment)}
                    </Button>
                    <Meta className="ml-auto">
                      {commentText.length} / {COMMENT_MAX}
                    </Meta>
                  </div>
                </div>
              ) : (
                <Hint>
                  {capabilities.comments
                    ? t(($) => $.shared.community.details.logInToComment)
                    : t(($) => $.shared.community.details.commentsReadOnly)}
                </Hint>
              )}

              <div className="space-y-3">
                {comments.map((c) => (
                  <div key={c.id} className="text-label border-b border-border/50 pb-2 last:border-0 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 min-w-0 font-medium">
                        <UserAvatar username={c.author?.username} avatarUrl={c.author?.avatarUrl} supporter={c.author?.supporter} size="xs" />
                        <UserName userId={c.author?.id} username={c.author?.username} role={c.author?.role} supporter={c.author?.supporter} />
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-meta text-muted-foreground">
                        {c.created_at ? formatServerDateTime(c.created_at) : ''}
                        {/* Said plainly, so a reader can tell a comment changed after the replies to it. */}
                        {c.edited_at && <span className="italic">{t(($) => $.shared.community.details.edited)}</span>}
                        {capabilities.comments && editingId !== c.id && (isOwnComment(c) || mayDelete(c) || (reportsEnabled && !isOwnComment(c))) && (
                          <span className="flex items-center">
                            {/* Per comment rather than per thread: an abusive reply under a listing that
                                is otherwise fine is the case this exists for. */}
                            {reportsEnabled && !isOwnComment(c) && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                aria-label={t(($) => $.shared.community.details.reportComment)}
                                onClick={() => setReportTarget({
                                  kind: 'comment',
                                  id: c.id,
                                  name: world.name,
                                  author: c.author?.username,
                                })}
                              >
                                <Flag className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {/* The pencil is the commenter's alone: moderation reaches as far as taking
                                a comment down, never as far as rewriting somebody's words. */}
                            {isOwnComment(c) && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                aria-label={t(($) => $.shared.community.details.editComment)}
                                onClick={() => { setEditingId(c.id); setEditDraft(c.content || ''); }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {mayDelete(c) && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-destructive hover:text-destructive/80"
                                aria-label={t(($) => $.shared.community.details.deleteComment)}
                                onClick={() => setPendingDelete(c.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </span>
                        )}
                      </span>
                    </div>

                    {capabilities.comments && editingId === c.id ? (
                      <div className="mt-2 space-y-2 min-w-0">
                        <PromptField
                          value={editDraft}
                          onChange={(next) => setEditDraft(next.slice(0, COMMENT_MAX))}
                          vocabulary={plainVocab}
                          markdown
                          ariaLabel={t(($) => $.shared.community.details.commentText)}
                          markdownPreview={FeedbackPreview}
                        >
                          <FeedbackSuggestPlugin threadTypes={null} />
                        </PromptField>
                        <div className="flex items-center gap-2">
                          <Button size="sm" onClick={handleSaveEdit} disabled={savingEdit || !editDraft.trim()}>
                            {savingEdit
                              ? t(($) => $.shared.community.details.saving)
                              : t(($) => $.shared.community.details.save)}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>
                            <X className="mr-2 h-4 w-4" /> {t(($) => $.shared.buttons.cancel)}
                          </Button>
                          <Meta className="ml-auto">
                            {editDraft.length} / {COMMENT_MAX}
                          </Meta>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1 min-w-0">
                        {/* Only a server that resolves links sends targets; without them a link stays as typed. */}
                        {c.targets
                          ? <FeedbackMarkdown text={c.content || ''} targets={c.targets} />
                          : <MarkdownRenderer text={c.content || ''} />}
                      </div>
                    )}
                  </div>
                ))}
                {/* One row per expected comment, up to a page; a listing with none skips straight to the
                    empty state. */}
                {!commentsAnswered && !commentsFailed && comments.length === 0 && Array.from({ length: Math.min(seededComments, COMMENTS_PAGE) }, (_, i) => (
                  <Skeleton key={i} className="h-14 w-full" data-testid="comment-placeholder" />
                ))}
                {comments.length === 0 && (commentsAnswered ? !commentsLoading : seededComments === 0) && (
                  <Hint>{t(($) => $.shared.community.details.noComments)}</Hint>
                )}
                {commentsHasMore && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={commentsLoading}
                    onClick={() => loadComments(world._id || world.id, commentsShown + COMMENTS_PAGE)}
                  >
                    {commentsLoading
                      ? t(($) => $.shared.community.details.loading)
                      : t(($) => $.shared.community.details.loadMore)}
                  </Button>
                )}
              </div>
                </FeedbackLinkContext.Provider>
              )}
            </div>
          </div>
        )}

        {capabilities.reports && <ReportDialog
          open={reportTarget !== null}
          onOpenChange={(isOpen) => { if (!isOpen) setReportTarget(null); }}
          target={reportTarget}
        />}

        {canSeeLikers && (
          <LikersDialog
            open={showLikers}
            onOpenChange={(next) => { setShowLikers(next); if (!next) setAuditLikers(false); }}
            auditOnOpen={auditLikers}
            listingId={world ? String(world._id || world.id) : null}
            listingName={world?.name}
            currentUser={currentUser}
            onLikesChanged={(likes) => { if (world) onLikesChanged?.(world, likes); }}
            onMarkerChanged={(reasons) => {
              if (!world) return;
              if (shownListing.current === String(world._id || world.id)) setFreshLikesMarker(reasons);
              onMarkerChanged?.(world, reasons);
            }}
          />
        )}

        {capabilities.comments && <ConfirmDialog
          open={!!pendingDelete}
          onOpenChange={(isOpen) => { if (!isOpen) setPendingDelete(null); }}
          title={t(($) => $.shared.community.details.deleteCommentTitle)}
          description={t(($) => $.shared.community.details.deleteCommentDescription)}
          confirmLabel={t(($) => $.shared.buttons.delete)}
          onConfirm={() => {
            const commentId = pendingDelete;
            setPendingDelete(null);
            if (commentId) void handleDeleteComment(commentId);
          }}
          onCancel={() => setPendingDelete(null)}
        />}
      </DialogContent>
    </Dialog>
  );
}
