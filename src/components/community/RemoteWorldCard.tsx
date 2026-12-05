import { memo } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { CalendarClock, Check, EyeOff, Download, Heart, HeartOff, MessageSquare, Pin, PinOff, Puzzle, Trash2, ShieldAlert, ShieldCheck, TicketX, X } from "lucide-react";
import { PinnedMark } from "@/components/community/PinnedMark";
import { SupporterUntilMark } from "@/components/community/SupporterUntilMark";
import { canHaveEndDate } from "@/lib/supporterEndDate";
import { HiddenGemMark } from "@/components/community/HiddenGemMark";
import { SupporterListingButton, SupporterNeedsVersion } from "@/components/community/SupporterListingButton";
import { NeedsVersion } from "@/components/NeedsVersion";
import { listingNeed, offeredState } from "@/lib/listingFormat";
import { isSupporterOnly } from "@/lib/supporterListingAction";
import { isPinned } from "@/lib/pinning";
import { ActionIcon } from "@/lib/actionIcons";
import { Progress } from "@/components/ui/progress";
import { Tip } from "@/components/ui/tooltip";
import IndeterminateProgress from "@/components/ui/indeterminate-progress";
import { cn } from "@/lib/utils";
import { mayPressHeart } from '@/lib/anonymousLikes';
import { CachedThumbnail } from "@/lib/useCachedThumbnail";
import { CardTags, type WorldRecord } from "@/components/WorldDetails";
import { LikeButton } from "@/components/community/LikeButton";
import { likeCountOf } from "@/lib/likeCount";
import { WorldCardShell } from "@/components/WorldCardShell";
import { type DownloadState } from "@/lib/downloadState";
import { KIND_LABELS, kindOf, kindHasMorphArt, kindHasThumbnail, showsMorphArt, type CatalogKind } from "@/lib/catalogKinds";
import { KindArt } from "@/components/community/KindArt";
import { EntityPlaceholderArt } from "@/components/EntityPlaceholderArt";
import { cardLayoutFor, thumbAspectFor, thumbFit } from "@/lib/thumbAspect";
import { isQuarantined } from "@/lib/quarantine";
import { ModerationMarker } from "@/components/community/ModerationMarker";
import { LikesMarker } from "@/components/community/LikesMarker";
import { likesMarkerOf } from "@/lib/likesMarker";
import { pendingFaceOf } from "@/lib/listingModeration";
import { usePendingThumbnail } from "@/lib/usePendingThumbnail";
import { API_BASE_URL } from "@/lib/apiBase";
import { useListingPrefetch } from "@/lib/useListingPrefetch";
import { UserAvatar } from "@/components/UserAvatar";
import { RoleBadge } from "@/components/RoleBadge";
import { SupporterBadge } from "@/components/SupporterBadge";
import { SUPPORTER_NAME_STYLES, flairTier } from "@/lib/supporterFlair";
import { canModerate, isAdmin, isStaff } from "@/lib/roles";
import { TutorialPopover } from "@/components/TutorialPopover";
import { PlaceBadges } from "@/components/PlaceBadges";
import type { TutorialEntry, TutorialNav } from "@/lib/tutorials";
import type { ContestPlacement } from "@/lib/contests";

/** The card's sentences that name the listing's kind, one whole sentence per kind. */
function kindLines(t: TFunction<'shared'>, kind: CatalogKind) {
  switch (kind) {
    case 'world': return {
      get hide() { return t(($) => $.shared.community.card.kinds.world.hide); },
      get download() { return t(($) => $.shared.community.card.kinds.world.download); },
      get redownload() { return t(($) => $.shared.community.card.kinds.world.redownload); },
      get downloadShort() { return t(($) => $.shared.community.card.kinds.world.downloadShort); },
      get withdraw() { return t(($) => $.shared.community.card.kinds.world.withdraw); },
      get delete() { return t(($) => $.shared.community.card.kinds.world.delete); },
    };
    case 'entity': return {
      get hide() { return t(($) => $.shared.community.card.kinds.entity.hide); },
      get download() { return t(($) => $.shared.community.card.kinds.entity.download); },
      get redownload() { return t(($) => $.shared.community.card.kinds.entity.redownload); },
      get downloadShort() { return t(($) => $.shared.community.card.kinds.entity.downloadShort); },
      get withdraw() { return t(($) => $.shared.community.card.kinds.entity.withdraw); },
      get delete() { return t(($) => $.shared.community.card.kinds.entity.delete); },
    };
    case 'dictionary': return {
      get hide() { return t(($) => $.shared.community.card.kinds.dictionary.hide); },
      get download() { return t(($) => $.shared.community.card.kinds.dictionary.download); },
      get redownload() { return t(($) => $.shared.community.card.kinds.dictionary.redownload); },
      get downloadShort() { return t(($) => $.shared.community.card.kinds.dictionary.downloadShort); },
      get withdraw() { return t(($) => $.shared.community.card.kinds.dictionary.withdraw); },
      get delete() { return t(($) => $.shared.community.card.kinds.dictionary.delete); },
    };
    case 'model': return {
      get hide() { return t(($) => $.shared.community.card.kinds.model.hide); },
      get download() { return t(($) => $.shared.community.card.kinds.model.download); },
      get redownload() { return t(($) => $.shared.community.card.kinds.model.redownload); },
      get downloadShort() { return t(($) => $.shared.community.card.kinds.model.downloadShort); },
      get withdraw() { return t(($) => $.shared.community.card.kinds.model.withdraw); },
      get delete() { return t(($) => $.shared.community.card.kinds.model.delete); },
    };
    case 'prompt': return {
      get hide() { return t(($) => $.shared.community.card.kinds.prompt.hide); },
      get download() { return t(($) => $.shared.community.card.kinds.prompt.download); },
      get redownload() { return t(($) => $.shared.community.card.kinds.prompt.redownload); },
      get downloadShort() { return t(($) => $.shared.community.card.kinds.prompt.downloadShort); },
      get withdraw() { return t(($) => $.shared.community.card.kinds.prompt.withdraw); },
      get delete() { return t(($) => $.shared.community.card.kinds.prompt.delete); },
    };
    case 'mascot': return {
      get hide() { return t(($) => $.shared.community.card.kinds.mascot.hide); },
      get download() { return t(($) => $.shared.community.card.kinds.mascot.download); },
      get redownload() { return t(($) => $.shared.community.card.kinds.mascot.redownload); },
      get downloadShort() { return t(($) => $.shared.community.card.kinds.mascot.downloadShort); },
      get withdraw() { return t(($) => $.shared.community.card.kinds.mascot.withdraw); },
      get delete() { return t(($) => $.shared.community.card.kinds.mascot.delete); },
    };
  }
}

interface RemoteWorldCardProps {
  world: WorldRecord;
  /** Contextual download state for this world (none / refresh / update). */
  downloadState: DownloadState;
  /** In-progress download fraction for this world (undefined when not downloading; -1 ⇒ size unknown). */
  downloadProgress: number | undefined;
  isAuthenticated: boolean;
  currentUser: WorldRecord | null;
  onView: (world: WorldRecord) => void;
  onHideWorld?: (worldId: string) => void;
  onHideAuthor?: (username: string) => void;
  onHideTag?: (tag: string) => void;
  onContextualDownload?: (world: WorldRecord, state: DownloadState) => void;
  /** Saves an importable file to the visitor's device rather than the local library. */
  onDeviceDownload?: (world: WorldRecord) => void;
  onDelete?: (worldId: string) => void;
  /** Records a like. Absent leaves the heart a plain count. */
  onLike?: (world: WorldRecord, liked: boolean) => Promise<void>;
  /** Starts authentication for a guest Like without mutating the listing. */
  onGuestLike?: (world: WorldRecord) => void;
  /** Whether this shell takes a signed-out reader's like at all. Off sends them to `onGuestLike`. */
  guestLikes?: boolean;
  /** Whether the server takes one right now. Off still lets a filled heart clear. */
  serverTakesLikes?: boolean;
  /** Opens the quarantine dialog. Admin surfaces only. */
  onQuarantine?: (world: WorldRecord) => void;
  /** Lifts a quarantine. Admin surfaces only. */
  onRelease?: (world: WorldRecord) => void;
  /** Pins the listing, or unpins it when it is pinned. Staff surfaces only. */
  onTogglePin?: (world: WorldRecord) => void;
  /** Marks the listing Supporter-only, or clears the mark. Staff surfaces only. */
  onToggleSupporterOnly?: (world: WorldRecord) => void;
  /** Opens the end-date editor of a Supporter-only listing. Admins only. */
  onEditSupporterEnd?: (world: WorldRecord) => void;
  /** Where this listing placed — the badge travels with the world, not with the tab it was won in. */
  placements?: ContestPlacement[];
  /** Opens a contest this listing placed in, from its place chip. */
  onOpenContest?: (contestId: string) => void;
  /** Take this listing out of the contest it was entered in. Offered on the contest tab, to its author. */
  onWithdraw?: (world: WorldRecord) => void;
  /** Opens the add-on review. On the author's own world listing only: a review is a world author's
   *  answer about their own world. */
  onManageAddons?: (world: WorldRecord) => void;
  /** The like tutorial, when this is the card chosen to anchor it. */
  likeTutorial?: TutorialEntry | null;
  likeTutorialNav?: TutorialNav;
  /** Whether the card sits in the staff's pinned review group, where its review badge shows its title only. */
  inReviewGroup?: boolean;
  /** Approves the waiting listing. Passed only when the viewer may decide it. */
  onApprove?: (world: WorldRecord) => void;
  /** Starts the rejection of the waiting listing. Passed only when the viewer may decide it. */
  onReject?: (world: WorldRecord) => void;
  /** Whether a review decision is in flight. */
  reviewBusy?: boolean;
  /** Opens the likes audit from the Likes Marker. Staff surfaces only. */
  onOpenLikes?: (world: WorldRecord) => void;
  /** Whether the card sits in a Hidden Gem slot. */
  hiddenGem?: boolean;
}

/** A single card in the community browser grid: thumbnail with a contextual download/hide overlay, plus title,
 *  description, author, counts, tags, and (for owners/admins) a delete control.
 *  Memoized: a catalog refresh that keeps a row's object skips its card. */
export const RemoteWorldCard = memo(function RemoteWorldCard({
  world, downloadState: dlState, downloadProgress, isAuthenticated, currentUser,
  onView, onHideWorld, onHideAuthor, onHideTag, onContextualDownload, onDeviceDownload, onDelete, onLike, onGuestLike, guestLikes = false, serverTakesLikes = false, onQuarantine, onRelease, onTogglePin, onToggleSupporterOnly, onEditSupporterEnd,
  placements = [], onOpenContest, onWithdraw, onManageAddons, likeTutorial, likeTutorialNav, inReviewGroup = false,
  onApprove, onReject, reviewBusy = false, onOpenLikes, hiddenGem = false,
}: RemoteWorldCardProps) {
  const { t } = useTranslation('shared');
  // Get the world ID (server uses _id)
  const worldId = world._id || world.id;
  const authorTier = flairTier(world.author?.supporter);
  const prefetch = useListingPrefetch(worldId);
  // Player-facing noun for this listing's kind, for the staff controls' labels.
  const noun = KIND_LABELS[kindOf(world)].one.toLowerCase();
  const lines = kindLines(t, kindOf(world));
  const isAvatar = kindOf(world) === 'model';
  const thumbAspect = thumbAspectFor(kindOf(world));
  const layout = cardLayoutFor(thumbAspect);
  const thumbClass = cn("w-full h-full", thumbFit(thumbAspect));

  // Whether to offer the moderation controls at all. What the server will actually allow is narrower —
  // staff moderate the room, not each other — and is checked per listing below.
  const viewerIsStaff = isStaff(currentUser);
  const quarantined = isQuarantined(world);
  // Only a shell that installs says a listing needs a newer app. The website's downloads are files.
  const need = onContextualDownload ? listingNeed(world) : undefined;
  const shownState = offeredState(dlState, need);

  // Check if the world is owned by the current user
  // Staff moderate the room, not each other: whether these controls do anything depends on who published
  // it, so the decision is per listing rather than per viewer.
  const mayModerate = viewerIsStaff && canModerate(currentUser, world.author);
  // A pin is not a moderation of its author, so every staff account may pin any listing.
  const canPin = viewerIsStaff && Boolean(onTogglePin);
  const pinned = isPinned(world);
  const supporterOnly = isSupporterOnly(world);
  // Clearing Supporter-only makes the clean files public, so only an admin may change it.
  const canMarkSupporterOnly = isAdmin(currentUser) && Boolean(onToggleSupporterOnly);

  const isOwnedByUser = isAuthenticated &&
    world.author &&
    currentUser &&
    (world.author.id === currentUser.id ||
     world.author.username === currentUser.username);

  // Only a world has add-ons, and only its own author answers them. Staff moderate a listing; they do not
  // write its author's recommendations.
  const manageAddons = onManageAddons && isOwnedByUser && kindOf(world) === 'world'
    ? onManageAddons
    : undefined;

  const open = () => onView(world);

  // A pinned update shows the change under review; a row without a preview keeps its live face.
  const preview = pendingFaceOf(world, inReviewGroup);
  const pendingThumb = usePendingThumbnail(preview?.thumbnail_url);
  const shownName = preview?.name || world.name;

  const likeControl = (
    <LikeButton
      count={likeCountOf(world)}
      liked={world.liked}
      // Static on your own listing, which the server refuses: liking it would make the count say how much
      // somebody has published rather than how many people liked it.
      onToggle={onLike && mayPressHeart({
        signedIn: isAuthenticated, ownListing: Boolean(isOwnedByUser),
        guestLikes, serverTakesLikes, liked: world.liked,
      })
        ? (next) => onLike(world, next)
        : !isAuthenticated && onGuestLike ? async () => { onGuestLike(world); } : undefined}
    />
  );

  return (
    <WorldCardShell
      // Highlight worlds with an available update with the semantic info tint + ring.
      frameClassName={cn(
        shownState === 'update'
          ? "border-info bg-info/10 ring-1 ring-info"
          : "bg-card",
      )}
      onClick={open}
      onOpen={open}
      {...prefetch}
      layout={layout}
      name={shownName}
      description={world.description}
      // An Avatar's description is its generated credit line, so a file crediting nobody has none to show.
      omitEmptyDescription={isAvatar}
      thumbnailOverlay={<>
      {/* On the art, which every card has at a fixed size, so no card or control moves for it. */}
      {need && downloadProgress === undefined && (() => {
        const state = (
          <NeedsVersion
            kind={need.kind}
            format={need.format}
            minVersion={need.minVersion}
            inline={layout !== 'split'}
            // Clear of the name and the hover actions: beside Download on wide art, between the two on tall art.
            className={cn(
              "absolute z-10 rounded-md border bg-background/90",
              layout === 'split'
                ? "inset-x-1 top-1/2 mx-auto w-fit -translate-y-1/2"
                : "left-1 top-1 max-w-[calc(100%-2.75rem)] gap-2 px-2 py-1 [&_button]:h-7 [&_p]:text-meta [&_p]:text-left",
            )}
          />
        );
        return supporterOnly
          ? <SupporterNeedsVersion world={world} kind={kindOf(world)} signedIn={isAuthenticated} downloadState={dlState}>{state}</SupporterNeedsVersion>
          : state;
      })()}
      {downloadProgress !== undefined ? (
        // Downloading: a centered status bar. -1 ⇒ size unknown.
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-3/4"
          onClick={(e) => e.stopPropagation()}
        >
          {downloadProgress < 0 ? (
            <IndeterminateProgress />
          ) : (
            <Progress value={downloadProgress * 100} className="h-2" />
          )}
        </div>
      ) : (
        /* Both actions fade in when the art is hovered, so an idle card is all art: a cluster with
           download — the primary action — in the corner opposite the name. Icon reflects whether the
           world is new, current (refresh), or has an update. */
        <div className={cn("absolute right-1 z-10 flex gap-1", layout === 'split' ? "bottom-1" : "top-1")}>
          {onHideWorld && <Tip tip={lines.hide}>
            <button
              onClick={(e) => { e.stopPropagation(); onHideWorld(worldId); }}
              className="p-1 rounded bg-overlay/50 text-white hover:bg-overlay/70 opacity-0 pointer-events-none transition-opacity group-hover:opacity-100 group-hover:pointer-events-auto focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <EyeOff className="h-5 w-5" />
            </button>
          </Tip>}
          {supporterOnly && onContextualDownload && (
            <SupporterListingButton world={world} kind={kindOf(world)} signedIn={isAuthenticated} onSignIn={onGuestLike} variant="card" downloadState={dlState} onDownload={onContextualDownload} />
          )}
          {!supporterOnly && onContextualDownload && <Tip tip={shownState === 'update' ? t(($) => $.shared.community.card.downloadNewer) : shownState === 'refresh' ? lines.redownload : lines.download}>
            <button
              disabled={Boolean(need)}
              onClick={(e) => { e.stopPropagation(); onContextualDownload?.(world, dlState); }}
              className="p-1 rounded bg-overlay/50 text-white hover:bg-overlay/70 disabled:text-white/40 disabled:hover:bg-overlay/50 opacity-0 pointer-events-none transition-opacity group-hover:opacity-100 group-hover:pointer-events-auto focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={shownState === 'update' ? t(($) => $.shared.community.card.updateAvailable) : shownState === 'refresh' ? lines.redownload : lines.download}
            >
              {shownState === 'update' ? (
                <ActionIcon.cloudUpdate className="h-5 w-5" />
              ) : shownState === 'refresh' ? (
                <ActionIcon.cloudRefresh className="h-5 w-5" />
              ) : (
                <ActionIcon.cloudDownload className="h-5 w-5" />
              )}
            </button>
          </Tip>}
          {!supporterOnly && !onContextualDownload && onDeviceDownload && <Tip tip={lines.download}>
            <button
              onClick={(e) => { e.stopPropagation(); onDeviceDownload(world); }}
              className="p-1 rounded bg-overlay/50 text-white hover:bg-overlay/70 opacity-0 pointer-events-none transition-opacity group-hover:opacity-100 group-hover:pointer-events-auto focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={lines.downloadShort}
            >
              <ActionIcon.cloudDownload className="h-5 w-5" />
            </button>
          </Tip>}
        </div>
      )}
      </>}
      thumbnail={!kindHasThumbnail(kindOf(world)) ? (
        <KindArt kind={kindOf(world)} />
      ) : showsMorphArt(world) ? (
        <EntityPlaceholderArt id={worldId} name={world.name ?? ''} />
      ) : pendingThumb.status === 'ready' ? (
        <img src={pendingThumb.src} alt={shownName} className={thumbClass} />
      ) : world.thumbnail_file ? (
        <CachedThumbnail
          file={world.thumbnail_file}
          url={`${API_BASE_URL}/thumbnails/${world.thumbnail_file}`}
          updatedAt={world.updated_at}
          alt={world.name}
          className={thumbClass}
          aspect={thumbAspect}
        />
      ) : world.thumbnail ? (
        <img
          src={world.thumbnail}
          alt={world.name}
          className={thumbClass}
        />
      ) : kindHasMorphArt(kindOf(world)) ? (
        <EntityPlaceholderArt id={worldId} name={world.name ?? ''} />
      ) : undefined}
      author={(
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <UserAvatar username={world.author?.username} avatarUrl={world.author?.avatarUrl} supporter={world.author?.supporter} size="xs" />
          <Tip
            tip={world.author?.username && onHideAuthor
              ? t(($) => $.shared.community.card.hideAuthor, { author: world.author.username })
              : undefined}
            labelsChild={false}
          >
            <span
              onClick={(e) => { e.stopPropagation(); if (world.author?.username) onHideAuthor?.(world.author.username); }}
              className={cn("truncate", authorTier && SUPPORTER_NAME_STYLES[authorTier], world.author?.username && onHideAuthor && "cursor-pointer hover:line-through")}
            >
              {world.author?.username
                ? t(($) => $.shared.community.card.byAuthor, { author: world.author.username })
                : t(($) => $.shared.community.card.byUnknown)}
            </span>
          </Tip>
          {authorTier && <SupporterBadge tier={authorTier} since={world.author?.supporter?.since} beatKey={world.author?.id ?? world.author?.username} />}
          <RoleBadge role={world.author?.role} />
        </span>
      )}
    >
      {/* Three counts across the row: likes take the left where downloads used to sit, and downloads move
          to the middle rather than shrinking — three evenly spread numbers read as one set. */}
      <div className="grid grid-cols-3 items-center text-meta text-muted-foreground mb-2">
        {likeTutorial && likeTutorialNav ? (
          // A span carries the anchor ref: LikeButton renders a bare element and forwards none.
          <TutorialPopover entry={likeTutorial} nav={likeTutorialNav} side="bottom" align="start">
            <span className="justify-self-start">{likeControl}</span>
          </TutorialPopover>
        ) : (
          <span className="justify-self-start">{likeControl}</span>
        )}
        {/* The number stays the content, not the accessible name — that would hide the count from
            a reader. */}
        <Tip tip={t(($) => $.shared.community.card.downloads, { count: world.downloads || 0 })} labelsChild={false}>
          <span className="flex items-center gap-1 justify-self-center">
            <Download className="h-3 w-3" /> {world.downloads || 0}
          </span>
        </Tip>
        <Tip tip={t(($) => $.shared.community.card.comments, { count: world.comment_count || 0 })} labelsChild={false}>
          <span className="flex items-center gap-1 justify-self-end">
            <MessageSquare className="h-3 w-3" /> {world.comment_count || 0}
          </span>
        </Tip>
      </div>

      {/* Won a contest: said on the card itself, so the honor is visible wherever the world is found
          rather than only in the tab the contest was run in. */}
      <PlaceBadges placements={placements} className="mb-2" shine onSelect={onOpenContest} />

      {/* Tags */}
      <div className="mb-2">
        {/* An Avatar never carries tags, so it has no tag line. */}
        <CardTags tags={world.tags || []} onHide={onHideTag} omitEmpty={isAvatar} />
      </div>

      <PinnedMark listing={world} className="mb-2" />
      <SupporterUntilMark listing={world} className="mb-2" />
      {hiddenGem && <HiddenGemMark className="mb-2" />}
      <ModerationMarker listing={world} titleOnly={inReviewGroup} className="mb-2" />
      {viewerIsStaff && onOpenLikes && <LikesMarker reasons={likesMarkerOf(world)} onOpen={() => onOpenLikes(world)} className="mb-2" />}

      {(onApprove || onReject || manageAddons || canPin || canMarkSupporterOnly || (onDelete && (isOwnedByUser || mayModerate))) && (
        <div className="mt-auto pt-1 flex justify-end gap-1">
          {onApprove && (
            // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): review decision
            <Tip tip="Approve and show it to players">
              <button
                className="p-1 text-success hover:text-success/80 disabled:opacity-50 disabled:pointer-events-none"
                disabled={reviewBusy}
                onClick={(e) => { e.stopPropagation(); onApprove(world); }}
                // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): review decision
                aria-label={`Approve ${shownName || noun}`}
              >
                <Check className="h-5 w-5" />
              </button>
            </Tip>
          )}
          {onReject && (
            // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): review decision
            <Tip tip="Reject and message the author">
              <button
                className="p-1 text-destructive hover:text-destructive/80 disabled:opacity-50 disabled:pointer-events-none"
                disabled={reviewBusy}
                onClick={(e) => { e.stopPropagation(); onReject(world); }}
                // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): review decision
                aria-label={`Reject ${shownName || noun}`}
              >
                <X className="h-5 w-5" />
              </button>
            </Tip>
          )}
          {canPin && onTogglePin && (
            <Tip
              // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): pin action
              tip={pinned ? "Remove it from the top of its section" : "Keep it at the top of its section"}
            >
              <button
                className="p-1 text-muted-foreground hover:text-foreground"
                onClick={(e) => { e.stopPropagation(); onTogglePin(world); }}
                // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): pin action
                aria-label={`${pinned ? 'Unpin' : 'Pin'} ${world.name || noun}`}
              >
                {pinned ? <PinOff className="h-5 w-5" /> : <Pin className="h-5 w-5" />}
              </button>
            </Tip>
          )}
          {canMarkSupporterOnly && supporterOnly && onEditSupporterEnd && canHaveEndDate(kindOf(world)) && (
            <Tip
              // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): Supporter-only schedule action
              tip="Change when each tier gets it"
            >
              <button
                className="p-1 text-muted-foreground hover:text-foreground"
                onClick={(e) => { e.stopPropagation(); onEditSupporterEnd(world); }}
                // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): Supporter-only schedule action
                aria-label={`Change the schedule of ${world.name || noun}`}
              >
                <CalendarClock className="h-5 w-5" />
              </button>
            </Tip>
          )}
          {canMarkSupporterOnly && onToggleSupporterOnly && (
            <Tip
              // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): Supporter-only toggle
              tip={supporterOnly ? "Let everyone download it" : "Limit the download to Supporters"}
            >
              <button
                className="p-1 text-muted-foreground hover:text-foreground"
                onClick={(e) => { e.stopPropagation(); onToggleSupporterOnly(world); }}
                // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): Supporter-only toggle
                aria-label={`${supporterOnly ? 'Remove Supporter-only from' : 'Make Supporter-only'} ${world.name || noun}`}
              >
                {supporterOnly ? <HeartOff className="h-5 w-5" /> : <Heart className="h-5 w-5" />}
              </button>
            </Tip>
          )}
          {/* Ahead of the removals, because it is not one. */}
          {manageAddons && (
            <Tip tip={t(($) => $.shared.community.card.manageAddonsTip)}>
              <button
                className="p-1 text-muted-foreground hover:text-foreground"
                onClick={(e) => { e.stopPropagation(); manageAddons(world); }}
                aria-label={world.name
                  ? t(($) => $.shared.community.card.manageAddonsNamed, { name: world.name })
                  : t(($) => $.shared.community.card.manageAddonsUnnamed)}
              >
                <Puzzle className="h-5 w-5" />
              </button>
            </Tip>
          )}
          {/* Leaving a contest is not deleting anything, so it reads as the trophy coming off rather than
              as a destructive control — and it is only ever on the author's own entry. */}
          {isOwnedByUser && onWithdraw && (
            <Tip tip={t(($) => $.shared.community.card.withdrawTip)}>
              <button
                className="p-1 text-muted-foreground hover:text-foreground"
                onClick={(e) => { e.stopPropagation(); onWithdraw(world); }}
                aria-label={world.name
                  ? t(($) => $.shared.community.card.withdrawNamed, { name: world.name })
                  : lines.withdraw}
              >
                <TicketX className="h-5 w-5" />
              </button>
            </Tip>
          )}
          {/* Quarantine is the gentler half of the same job as Delete, so it sits beside it. */}
          {mayModerate && !quarantined && onQuarantine && (
            <Tip
              // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): quarantine action
              tip="Quarantine it while the author fixes it"
            >
              <button
                className="p-1 text-warning hover:text-warning/80"
                onClick={(e) => { e.stopPropagation(); onQuarantine(world); }}
                // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): quarantine action
                aria-label={`Quarantine ${world.name || noun}`}
              >
                <ShieldAlert className="h-5 w-5" />
              </button>
            </Tip>
          )}
          {mayModerate && quarantined && onRelease && (
            <Tip
              // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): release action
              tip="Put it back in Community Creations"
            >
              <button
                className="p-1 text-success hover:text-success/80"
                onClick={(e) => { e.stopPropagation(); onRelease(world); }}
                // eslint-disable-next-line i18next/no-literal-string -- staff-only text (Q9): release action
                aria-label={`Release ${world.name || noun}`}
              >
                <ShieldCheck className="h-5 w-5" />
              </button>
            </Tip>
          )}
          {onDelete && (isOwnedByUser || mayModerate) && (
            <button
              className="p-1 text-destructive hover:text-destructive/80"
              onClick={(e) => { e.stopPropagation(); onDelete(worldId); }}
              aria-label={lines.delete}
            >
              <Trash2 className="h-5 w-5" />
            </button>
          )}
        </div>
      )}
    </WorldCardShell>
  );
});
