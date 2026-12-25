import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Trans, useTranslation } from "react-i18next";
import { i18n } from "@/i18n/instance";
import { toast } from "react-toastify";
import { toastError } from "@/lib/linkToast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Hint, Meta } from "@/components/ui/typography";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import WorldStorageService, { type ListingDetails } from "@/services/WorldStorageService";
import { type WorldRecord } from "@/components/WorldDetails";
import type { CatalogKind } from "@/lib/catalogKinds";
import { publishedMessage } from "@/lib/listingModeration";
import { PolicyDialog } from "@/components/menu/PolicyDialog";
import { usePublishPolicies } from "@/lib/usePublishPolicies";
import PolicyService, { TERMS_REQUIRED } from "@/services/PolicyService";
import { publishTags, type PublishPayload } from "@/lib/publishPayload";
import { remoteImagesInContent } from "@/lib/embedRemoteImages";
import { isExpiringImageHost } from "@/lib/imageBytes";
import { ContestEntryCard } from "@/components/menu/ContestEntryCard";
import { SupporterOnlyCard } from "@/components/menu/SupporterOnlyCard";
import AuthService from "@/services/AuthService";
import { isAdmin } from "@/lib/roles";
import { planSchedule, type DaysText } from "@/lib/supporterScheduleEdit";
import { activeContestOf, entriesOf } from "@/lib/contests";
import { CONTEST_ALREADY_ENTERED, CONTEST_NOT_ACTIVE } from "@/services/WorldStorageService";
import { useContestWithdrawal } from "@/lib/useContestWithdrawal";
import { useDevEventSample } from "@/lib/useDevEventSample";
import { useDevRoute } from "@/lib/devRouter";
import { SurfaceTab } from "@/components/ui/surface";
import { ChangelogEntryDialog } from "@/components/community/ChangelogEntryDialog";
import { type ChangelogDraft } from "@/lib/listingChangelog";
import { LinkedContentSection } from "@/components/menu/LinkedContentSection";
import { CompatibleWorldsSection } from "@/components/menu/CompatibleWorldsSection";
import { hasLinkedContent, type LinkedWorldContent } from "@/lib/publishLinks";
import { offersCompatibility, usePublishLinks } from "@/lib/usePublishLinks";
import { AlertTriangle, ScrollText, Trophy } from "lucide-react";
import type { ServerEvent } from "@/types";
import { useMountedRef } from "@/lib/useMountedRef";
import { ImageUpload } from "@/lib/UtilityComponents";
import { blobToDataUrl } from "@/lib/imageSource";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** The Expression select's value for the Initial pick's own expression. */
// eslint-disable-next-line no-restricted-syntax -- select value id
const INITIAL_EXPRESSION = '__initial__';
// eslint-disable-next-line no-restricted-syntax -- the new-listing radio value
const NEW_LISTING = 'new';

/** The dialog's sentences that name the kind being published. */
interface KindCopy {
  readonly title: string;
  readonly description: string;
  readonly publishAsNew: string;
  readonly updateExisting: string;
  readonly loadFailed: string;
  readonly publishFailed: string;
  readonly entryNotSaved: string;
  readonly notPublished: string;
}

/** One whole sentence per kind, read at call time. */
function kindCopy(kind: CatalogKind): KindCopy {
  switch (kind) {
    case 'world': return {
      get title() { return i18n.t(($) => $.game.publish.kinds.world.title); },
      get description() { return i18n.t(($) => $.game.publish.kinds.world.description); },
      get publishAsNew() { return i18n.t(($) => $.game.publish.kinds.world.publishAsNew); },
      get updateExisting() { return i18n.t(($) => $.game.publish.kinds.world.updateExisting); },
      get loadFailed() { return i18n.t(($) => $.game.publish.kinds.world.loadFailed); },
      get publishFailed() { return i18n.t(($) => $.game.publish.kinds.world.publishFailed); },
      get entryNotSaved() { return i18n.t(($) => $.game.publish.kinds.world.entryNotSaved); },
      get notPublished() { return i18n.t(($) => $.game.publish.kinds.world.notPublished); },
    };
    case 'entity': return {
      get title() { return i18n.t(($) => $.game.publish.kinds.entity.title); },
      get description() { return i18n.t(($) => $.game.publish.kinds.entity.description); },
      get publishAsNew() { return i18n.t(($) => $.game.publish.kinds.entity.publishAsNew); },
      get updateExisting() { return i18n.t(($) => $.game.publish.kinds.entity.updateExisting); },
      get loadFailed() { return i18n.t(($) => $.game.publish.kinds.entity.loadFailed); },
      get publishFailed() { return i18n.t(($) => $.game.publish.kinds.entity.publishFailed); },
      get entryNotSaved() { return i18n.t(($) => $.game.publish.kinds.entity.entryNotSaved); },
      get notPublished() { return i18n.t(($) => $.game.publish.kinds.entity.notPublished); },
    };
    case 'dictionary': return {
      get title() { return i18n.t(($) => $.game.publish.kinds.dictionary.title); },
      get description() { return i18n.t(($) => $.game.publish.kinds.dictionary.description); },
      get publishAsNew() { return i18n.t(($) => $.game.publish.kinds.dictionary.publishAsNew); },
      get updateExisting() { return i18n.t(($) => $.game.publish.kinds.dictionary.updateExisting); },
      get loadFailed() { return i18n.t(($) => $.game.publish.kinds.dictionary.loadFailed); },
      get publishFailed() { return i18n.t(($) => $.game.publish.kinds.dictionary.publishFailed); },
      get entryNotSaved() { return i18n.t(($) => $.game.publish.kinds.dictionary.entryNotSaved); },
      get notPublished() { return i18n.t(($) => $.game.publish.kinds.dictionary.notPublished); },
    };
    case 'model': return {
      get title() { return i18n.t(($) => $.game.publish.kinds.model.title); },
      get description() { return i18n.t(($) => $.game.publish.kinds.model.description); },
      get publishAsNew() { return i18n.t(($) => $.game.publish.kinds.model.publishAsNew); },
      get updateExisting() { return i18n.t(($) => $.game.publish.kinds.model.updateExisting); },
      get loadFailed() { return i18n.t(($) => $.game.publish.kinds.model.loadFailed); },
      get publishFailed() { return i18n.t(($) => $.game.publish.kinds.model.publishFailed); },
      get entryNotSaved() { return i18n.t(($) => $.game.publish.kinds.model.entryNotSaved); },
      get notPublished() { return i18n.t(($) => $.game.publish.kinds.model.notPublished); },
    };
    case 'prompt': return {
      get title() { return i18n.t(($) => $.game.publish.kinds.prompt.title); },
      get description() { return i18n.t(($) => $.game.publish.kinds.prompt.description); },
      get publishAsNew() { return i18n.t(($) => $.game.publish.kinds.prompt.publishAsNew); },
      get updateExisting() { return i18n.t(($) => $.game.publish.kinds.prompt.updateExisting); },
      get loadFailed() { return i18n.t(($) => $.game.publish.kinds.prompt.loadFailed); },
      get publishFailed() { return i18n.t(($) => $.game.publish.kinds.prompt.publishFailed); },
      get entryNotSaved() { return i18n.t(($) => $.game.publish.kinds.prompt.entryNotSaved); },
      get notPublished() { return i18n.t(($) => $.game.publish.kinds.prompt.notPublished); },
    };
    case 'mascot': return {
      get title() { return i18n.t(($) => $.game.publish.kinds.mascot.title); },
      get description() { return i18n.t(($) => $.game.publish.kinds.mascot.description); },
      get publishAsNew() { return i18n.t(($) => $.game.publish.kinds.mascot.publishAsNew); },
      get updateExisting() { return i18n.t(($) => $.game.publish.kinds.mascot.updateExisting); },
      get loadFailed() { return i18n.t(($) => $.game.publish.kinds.mascot.loadFailed); },
      get publishFailed() { return i18n.t(($) => $.game.publish.kinds.mascot.publishFailed); },
      get entryNotSaved() { return i18n.t(($) => $.game.publish.kinds.mascot.entryNotSaved); },
      get notPublished() { return i18n.t(($) => $.game.publish.kinds.mascot.notPublished); },
    };
  }
}

/** A Mascot's expression layers, and a renderer for its Initial look with one of them in place. */
export interface MascotThumbnailLooks {
  expressions: readonly { id: string; name: string }[];
  /** A WebP data URL; null draws the Initial pick's own expression. */
  render: (expression: string | null) => Promise<string>;
}

interface PublishModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAuthenticated: boolean;
  /** What to publish, built by the per-kind helpers in `lib/publishPayload`. */
  payload: PublishPayload | null;
  /** The events running right now, from the events poll. Only a contest among them is read here. */
  events?: ServerEvent[];
  /**
   * The local record this payload was built from. A world links itself to the listing it becomes, which
   * is what the community browser tracks and what carries a contest win back. A character or a dictionary
   * names the library item its Compatible Worlds are derived from, and a prompt names its preset. An
   * Avatar passes none.
   */
  localId?: string;
  /** The listing the local copy is linked to. Preselected as the update target when it is one of the user's own. */
  linkedListingId?: string;
  /** Called once a published world's link has been written, so the caller can re-read its library. */
  onLinked?: () => void;
  /** Called after any successful publish with the listing it became, for a caller that links its own copy. */
  onPublished?: (listing: { id: string; updatedAt?: string }) => void;
  /** A Mascot's expressions for the thumbnail picker. */
  mascotLooks?: MascotThumbnailLooks;
}

/**
 * Publish a world, character, dictionary, Avatar, or prompt to the community server — as a new listing, or by replacing
 * one of the user's own. Kind-agnostic: it takes a ready payload and names itself from `payload.kind`, so
 * the mapping from each kind's fields lives in `lib/publishPayload` rather than here.
 *
 * The overwrite list is fetched per kind: your characters are never offered as targets for a world.
 */
export function PublishModal({
  open, onOpenChange, isAuthenticated, payload, events = [], localId, linkedListingId, onLinked, onPublished, mascotLooks,
}: PublishModalProps) {
  const [userWorlds, setUserWorlds] = useState<WorldRecord[]>([]);
  const [selectedWorldToOverride, setSelectedWorldToOverride] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  // Whether this upload is also a contest entry, and what the server said if it refused to take it.
  const [enterContest, setEnterContest] = useState(false);
  const [contestError, setContestError] = useState('');
  // An admin's new Mascot listing, created Supporter-only and pinned.
  const [supporterOnly, setSupporterOnly] = useState(false);
  // Days each tier gets it before the next; blank skips a stage, and none at all keeps it Supporter-only with no end.
  const [supporterDaysText, setSupporterDaysText] = useState<DaysText>({});
  // Whether it opens to everyone after the last stage.
  const [supporterGoPublic, setSupporterGoPublic] = useState(true);
  // A Mascot's own thumbnail, replacing the Initial render the payload carries.
  const [thumbnailOverride, setThumbnailOverride] = useState<string | null>(null);
  // The expression drawn into the Initial look for the thumbnail, and that render. An upload wins over both.
  const [thumbnailExpression, setThumbnailExpression] = useState<string | null>(null);
  const [expressionThumbnail, setExpressionThumbnail] = useState<string | null>(null);
  const expressionRequest = useRef(0);

  // The optional note about what changed. Held here until the update-publish succeeds, so a refused
  // upload costs nothing that was written. `changelogSupported` stays false against a server that has
  // never heard of changelogs, which is what keeps the section off screen there.
  const [changelogDraft, setChangelogDraft] = useState<ChangelogDraft | null>(null);
  const [changelogSupported, setChangelogSupported] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  // Mirrors of the two above for a publish already in flight, which the author can still write into.
  const changelogDraftRef = useRef<ChangelogDraft | null>(null);
  const changelogOpenRef = useRef(false);
  /** Set while a finished upload waits on an entry still being written. */
  const entrySettledRef = useRef<(() => void) | null>(null);
  const changelogReqRef = useRef(0);
  // The request id still matches after an unmount, so it alone cannot stop a late answer.
  const mountedRef = useMountedRef();

  /** Draw the thumbnail with `expression`, dropping any upload. A later pick wins over a slower render. */
  const chooseExpression = async (expression: string | null) => {
    if (!mascotLooks) return;
    const request = ++expressionRequest.current;
    setThumbnailExpression(expression);
    setThumbnailOverride(null);
    if (expression === null) { setExpressionThumbnail(null); return; }
    try {
      const rendered = await mascotLooks.render(expression);
      if (mountedRef.current && request === expressionRequest.current) setExpressionThumbnail(rendered);
    } catch (error) {
      if (mountedRef.current) toastError(error, i18n.t(($) => $.game.publish.expressionDrawFailed));
    }
  };
  /** The answer, once one listing has given it. Null until then, and again on the next opening. */
  const changelogSupportRef = useRef<boolean | null>(null);

  // The overwrite target's own listing, for the relationships a publish over it has to preserve. Null
  // while nothing has been asked for, and null again when the request failed — `listingPending` is what
  // tells those apart, so a failed request does not hold the linked-content rows off screen forever.
  const [listing, setListing] = useState<ListingDetails | null>(null);
  const [listingPending, setListingPending] = useState(false);

  const policies = usePublishPolicies(open, isAuthenticated);
  // Which popup is in the way, and what the publish was going to do once it clears.
  const [pendingTarget, setPendingTarget] = useState<string | null>(null);
  const [showGate, setShowGate] = useState(false);
  const [tagNoticeOpen, setTagNoticeOpen] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);

  const kind = payload?.kind ?? 'world';
  // Pure inspection of the payload — no request, so this is right the moment the modal opens. A prompt
  // carries no images, so a link in its text is not one.
  const expiringCount = useMemo(
    () => (payload && payload.kind !== 'prompt'
      ? remoteImagesInContent(payload.contentData).filter(isExpiringImageHost).length
      : 0),
    [payload],
  );
  const { t } = useTranslation(['game', 'shared']);
  const copy = kindCopy(kind);
  // Whether this publish needs the target listing's relationships: a component or a prompt always does, and a world
  // does once its content follows a source. Read from the payload, so it is settled before the library
  // loads. A world that follows nothing states an empty required set without reading anything.
  const declaresRelationships = offersCompatibility(kind)
    || (kind === 'world' && hasLinkedContent(payload?.contentData as LinkedWorldContent));

  /** The listing this publish would replace, or null when it is publishing something new. */
  const overwriteTarget = selectedWorldToOverride && selectedWorldToOverride !== 'new'
    ? selectedWorldToOverride
    : null;

  const links = usePublishLinks({
    open, kind, contentData: payload?.contentData, localId, overwriteTarget, listing, listingPending,
  });

  // DEV: `#dev?view=mainMenu&modal=publish` serves a canned running contest instead of the events poll,
  // so the opt-in card is checkable without one really running (the ack modal's precedent).
  const devRoute = useDevRoute();
  const devFixture = import.meta.env.DEV && devRoute?.modal === 'publish';
  const samples = useDevEventSample(devFixture);
  const devEvents = useMemo(() => (samples ? [samples.devEventSample()] : []), [samples]);

  // Entering happens at publish time, so the opt-in belongs to a new listing only: a contest flag on an
  // overwrite would mean moving a listing that already exists into the contest, which nothing supports.
  // The card itself reaches further than the opt-in does — see `showContestCard`.
  const contest = activeContestOf(devFixture ? devEvents : events);
  // The author's own listings are already on hand for the overwrite list, and they carry the column — so
  // an entry that would be refused is known before the upload rather than after it.
  const existingEntry = contest ? entriesOf(userWorlds, contest.id)[0] ?? null : null;
  const enteredName = existingEntry ? String(existingEntry.name ?? t(($) => $.game.publish.unnamedEntry)) : null;
  const enteredId = existingEntry ? String(existingEntry._id || existingEntry.id) : null;
  // Updating the entered listing is not a decision about entering — the entry rides along whatever
  // happens here — so the card stays as context rather than vanishing the moment that row is picked.
  const updatingEntry = Boolean(enteredId) && selectedWorldToOverride === enteredId;
  const showContestCard = Boolean(contest) && kind === 'world'
    && (selectedWorldToOverride === 'new' || updatingEntry);
  // Mascots and worlds are the kinds a Supporter-only listing can download (R16). An update keeps the listing's flag.
  const showSupporterCard = (kind === 'mascot' || kind === 'world') && selectedWorldToOverride === 'new' && isAdmin(AuthService.getCurrentUser());
  const publishesSupporterOnly = showSupporterCard && supporterOnly;
  const supporterPlan = useMemo(() => planSchedule(supporterDaysText, supporterGoPublic), [supporterDaysText, supporterGoPublic]);
  // A filled days field the server would refuse holds the publish back.
  const supporterDaysInvalid = publishesSupporterOnly && supporterPlan.invalid.length > 0;
  // What's open right now, readable from inside an async callback that captured an older `kind`.
  const kindRef = useRef(kind);
  kindRef.current = kind;

  // Fetch the user's listings of this kind — the only valid overwrite targets.
  // The preselect is armed once per opening: a later re-read must not undo a pick the user made.
  const preselectRef = useRef(false);
  const fetchUserWorlds = async () => {
    if (!isAuthenticated) return;

    try {
      const listings = await WorldStorageService.getUserWorlds(kind);
      // Only adopt a response that still matches what's open. Two publishes in quick succession (a world,
      // then a character) race: the world's slower request would otherwise resolve last and fill a
      // character dialog with worlds — every row then a wrong-kind overwrite target.
      if (kindRef.current !== kind) return;
      setUserWorlds(listings);
      const owns = (id: string) => listings.some((row: WorldRecord) => String(row._id || row.id) === id);
      // A downloaded copy links to someone else's listing, so only an own listing is preselected.
      const preselected = preselectRef.current && linkedListingId && owns(linkedListingId) ? linkedListingId : NEW_LISTING;
      preselectRef.current = false;
      // A target picked under another account is not in this one's list.
      setSelectedWorldToOverride((current) => (current && current !== NEW_LISTING && owns(current) ? current : preselected));
    } catch (error) {
      console.error('Error fetching user listings:', error);
      if (kindRef.current !== kind) return;
      setPublishError(kindCopy(kind).loadFailed);
    }
  };

  // Withdrawing re-reads the listings this modal already fetched, which is what the card's preflight is
  // built from: the switch arms itself again in place, with no reopen and no reload.
  const withdrawal = useContestWithdrawal(() => { void fetchUserWorlds(); });

  const setDraft = useCallback((draft: ChangelogDraft | null) => {
    changelogDraftRef.current = draft;
    setChangelogDraft(draft);
  }, []);

  // The dialog submits before it closes, so a waiting publish reads the saved draft, or the old one on Cancel.
  const setEntryOpen = useCallback((next: boolean) => {
    changelogOpenRef.current = next;
    setChangelogOpen(next);
    if (!next) {
      entrySettledRef.current?.();
      entrySettledRef.current = null;
    }
  }, []);

  /** Publish as a new listing, or replace `targetId` when given one. */
  const publish = async (targetId: string | null) => {
    if (!payload) return;
    setPublishError('');
    setContestError('');
    setIsPublishing(true);

    // Read at the upload, not captured when Publish was pressed: the upload gate can send this whole
    // path round again, and the entry has to survive that trip as surely as the target does.
    const entering = !targetId && enterContest && !enteredName && contest ? contest.id : null;

    try {
      // Required sources first, and the world only once every one of them exists. A source that fails
      // leaves the world unpublished with Retry; the ones that went up stay published and are skipped on
      // the next attempt, so retrying never creates a second listing for the same library item.
      if (kind === 'world') {
        const ready = await links.publishSources(
          (sourcePayload) => WorldStorageService.publishItem(sourcePayload, null, null),
        );
        if (!ready) return;
      }

      const declared = links.declarePayload(payload);
      const mascotThumbnail = thumbnailOverride ?? expressionThumbnail;
      const created = await WorldStorageService.publishItem({
        ...declared,
        ...(kind === 'mascot' && mascotThumbnail ? { thumbnail: mascotThumbnail } : {}),
        ...(!targetId && publishesSupporterOnly ? { supporterOnly: true, ...(supporterPlan.payload ? { supporterSchedule: supporterPlan.payload } : {}) } : {}),
      }, targetId, entering);

      // The author's copy becomes a copy of the listing it just became, the way a downloaded one is —
      // which is what carries a later contest win back to the library they actually work in. The listing's
      // post-publish stamp rides along so their own card doesn't then offer them their own upload as an
      // update. Failing to write it costs a link, never the publish, so its own failure is swallowed here
      // rather than reaching the catch below and reading as a refused upload.
      const listingId = created?._id || created?.id;
      if (kind === 'world' && localId && listingId) {
        const linked = await WorldStorageService.linkWorldToListing(localId, String(listingId), created?.updated_at)
          .then(() => true)
          .catch((error) => { console.error('Failed to link the published world to its listing:', error); return false; });
        // The library list the caller is holding predates the link, and the community browser reads its
        // download states from it — so without this the author's own listing offers them a first download.
        if (linked) onLinked?.();
      }
      if (listingId) onPublished?.({ id: String(listingId), updatedAt: created?.updated_at });

      // Sent only now that the update is really up: an entry describing changes nobody received would be
      // a lie in the listing's own history, so a refused publish must leave the draft where it is. Its own
      // failure is answered on its own rather than reaching the catch below — the update did go out, and
      // reading that as a refused upload would be the same lie the other way round.
      // Read through refs: the author can write or change the entry while the upload runs.
      if (targetId && changelogOpenRef.current) {
        await new Promise<void>((resolve) => { entrySettledRef.current = resolve; });
      }
      const draft = changelogDraftRef.current;
      let entryHeld = false;
      if (targetId && draft) {
        try {
          entryHeld = (await WorldStorageService.createChangelogEntry(targetId, draft)).pending === true;
        } catch (error) {
          toastError(error, {
            headline: kindCopy(kind).entryNotSaved,
          });
          console.error('Failed to attach the changelog entry:', error);
        }
      }

      // No refetch: the modal closes here and reloads its listings on the next open, so re-reading them
      // only to discard them is a round-trip the user waits on.
      onOpenChange(false);
      toast.success(publishedMessage(kind, Boolean(targetId), created, entryHeld));
    } catch (error) {
      // The gate can be raised, or an acceptance reset, after this modal read its policy state. The
      // server is the authority, so its refusal reopens the popup rather than showing a dead error.
      const code = (error as { code?: string }).code;

      // A contest refusal is about the switch, so it is answered where the switch is — the card keeps the
      // contest's name beside it, and losing the whole publish to a toast would take that with it.
      if (code === CONTEST_ALREADY_ENTERED || code === CONTEST_NOT_ACTIVE) {
        setContestError((error as Error).message || i18n.t(($) => $.game.publish.contestClosed));
        setEnterContest(false);
        return;
      }

      if (code === TERMS_REQUIRED) {
        await policies.refresh();
        policies.reopen();
        setPendingTarget(targetId);
        setShowGate(true);
        return;
      }

      setPublishError((error as Error).message || kindCopy(kind).publishFailed);
    } finally {
      setIsPublishing(false);
    }
  };

  /**
   * Everything between pressing Publish and the upload: the gate first if it applies, then the tag
   * notice, then the publish itself.
   */
  const withTagNotice = async (targetId: string | null) => {
    if (!payload || !policies.tagNotice) return publish(targetId);

    try {
      const matched = await PolicyService.matchTags(publishTags(payload));
      if (matched.length > 0) {
        setPendingTarget(targetId);
        setTagNoticeOpen(true);
        return;
      }
    } catch (error) {
      // Advisory only — a failed check must never stop a publish the server would have allowed.
      console.error('Failed to check publish tags:', error);
    }

    return publish(targetId);
  };

  const handlePublish = () => {
    const targetId = selectedWorldToOverride && selectedWorldToOverride !== 'new' ? selectedWorldToOverride : null;

    if (policies.gateBlocks) {
      setPendingTarget(targetId);
      setShowGate(true);
      return;
    }

    return withTagNotice(targetId);
  };

  const handleGateAccept = async () => {
    setIsAccepting(true);
    try {
      await policies.accept();
      setShowGate(false);
      await withTagNotice(pendingTarget);
    } catch (error) {
      setPublishError((error as Error).message || i18n.t(($) => $.game.publish.acceptanceFailed));
      setShowGate(false);
    } finally {
      setIsAccepting(false);
    }
  };

  const handleGateDecline = () => {
    policies.decline();
    setShowGate(false);
  };

  // The listing behind the selected row, for two answers.
  //
  // Whether this server keeps changelogs at all is about the deploy, not about the listing, so it is
  // asked once per opening. Asked only once picking an existing listing has made it relevant: a first
  // publish has no history to add to. The question rides the single-listing endpoint, which serves the
  // thumbnail as a base64 data-URI, so clicking down five rows would otherwise fetch five thumbnails to
  // learn one boolean.
  //
  // What a listing requires and what it is offered for belong to that listing, so a publish that
  // declares either reads every row it lands on. One that declares neither still asks once, for the
  // changelog, and no more.
  useEffect(() => {
    // A note written about one listing must not ride along on a publish to another.
    setDraft(null);
    setListing(null);
    if (!overwriteTarget) {
      setChangelogSupported(false);
      setListingPending(false);
      return;
    }
    const cached = changelogSupportRef.current;
    if (cached !== null) setChangelogSupported(cached);
    if (cached !== null && !declaresRelationships) {
      setListingPending(false);
      return;
    }

    const reqId = ++changelogReqRef.current;
    setListingPending(true);
    void WorldStorageService.fetchListingDetails(overwriteTarget).then((details) => {
      if (!mountedRef.current || reqId !== changelogReqRef.current) return;
      const supported = (details?.changelog ?? null) !== null;
      changelogSupportRef.current = supported;
      setChangelogSupported(supported);
      setListing(details);
      setListingPending(false);
    });
  }, [overwriteTarget, declaresRelationships, mountedRef, setDraft]);

  // Start each opening, and each kind, clean. A sign-out leaves what the player entered in place.
  useEffect(() => {
    if (!open) return;
    // Reset before the fetch, not after it. The modal is mounted for the app's lifetime, so its state
    // outlives a close: a target picked for a previous publish would otherwise still be selected — and
    // selectable — until the network resolved, or forever if it failed. Publishing in that window PUT the
    // new content over the old target, across kinds.
    setSelectedWorldToOverride(NEW_LISTING);
    setUserWorlds([]);
    setPublishError('');
    setEnterContest(false);
    setContestError('');
    setSupporterOnly(false);
    setSupporterDaysText({});
    setSupporterGoPublic(true);
    setThumbnailOverride(null);
    setThumbnailExpression(null);
    setExpressionThumbnail(null);
    expressionRequest.current += 1;
    // Asked again on the next opening rather than held for the app's lifetime: this dialog is mounted for
    // the whole session, and one refused request must not hide the feature until a restart.
    changelogSupportRef.current = null;
    preselectRef.current = true;
  }, [open, kind]);

  // Load the user's listings when the modal opens, the kind changes, or an account signs in.
  useEffect(() => {
    if (!open) return;
    void fetchUserWorlds();
    // Fetch only when the modal opens, auth changes, or the kind changes — not on fetchUserWorlds identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fetches on open, auth or kind only
  }, [open, isAuthenticated, kind]);

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Bounded height + a scrolling middle: the list grows with every world the author has published,
          and an unbounded dialog would grow out of the viewport (it's centered) taking the Publish button
          with it, unreachable. Header and footer stay put; only the options scroll. */}
      <DialogContent surface="publish" className="sm:max-w-[500px] max-h-[85dvh] flex flex-col">
        <SurfaceTab ledger="publish" tab={kind} />
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 min-h-0">
          <div className="py-4 pr-3">
            {publishError && (
              <div className="mb-4 p-3 bg-destructive/10 border border-destructive/30 rounded-md text-label text-destructive">
                {publishError}
              </div>
            )}

            {policies.showBlockedNotice && (
              <div className="mb-4 p-3 bg-muted border rounded-md text-label">
                <p className="font-medium">{policies.gate?.title}</p>
                <p className="text-muted-foreground mt-1">{t(($) => $.game.publish.termsDeclined)}</p>
                <Button
                  variant="link"
                  className="px-0 h-auto mt-1"
                  onClick={() => { policies.reopen(); setShowGate(true); }}
                >
                  {t(($) => $.game.publish.reviewTerms)}
                </Button>
              </div>
            )}

            <div className="space-y-4">
              <h3 className="text-label font-medium">{t(($) => $.game.publish.selectOption)}</h3>

              <RadioGroup value={selectedWorldToOverride ?? undefined} onValueChange={setSelectedWorldToOverride}>
                {/* Publish as new option */}
                <div className="flex items-start space-x-2 p-2 rounded-md hover:bg-accent">
                  <RadioGroupItem value="new" id="publish-new" />
                  <div className="grid gap-1">
                    <Label htmlFor="publish-new">{copy.publishAsNew}</Label>
                  </div>
                </div>

                {/* Existing worlds */}
                {userWorlds.length > 0 && (
                  <>
                    <div className="mt-4 mb-2">
                      <h4 className="text-label font-medium">{copy.updateExisting}</h4>
                    </div>

                    {userWorlds.map(world => {
                      // Get the ID (server uses _id)
                      const worldId = world._id || world.id;

                      // Create a unique ID for the radio item
                      const radioId = `world-${worldId}`;

                      // Extract the first 5 characters of the ID for display
                      const shortId = worldId ? worldId.substring(0, 5) : '';

                      // Get download count
                      const downloads = world.downloads || 0;

                      return (
                        <div key={worldId} className="flex items-start space-x-2 p-2 rounded-md hover:bg-accent">
                          <RadioGroupItem value={worldId} id={radioId} />
                          <div className="grid gap-1">
                            <Label htmlFor={radioId}>
                              {t(($) => $.game.publish.listingOption, { name: world.name ?? '', shortId, downloads })}
                            </Label>
                            {/* Which listing carries the entry, said on the row where it is picked —
                                otherwise an author updating a world has no way to know it is the one. */}
                            {contest && worldId === enteredId && (
                              <span className="inline-flex w-fit items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-meta text-warning">
                                <Trophy className="h-3 w-3" aria-hidden />
                                {t(($) => $.game.publish.inContest, { contest: contest.title })}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </RadioGroup>
            </div>

            {/* Only for an update, and only where the server keeps changelogs. Optional throughout: a
                quick fix should not have to be written up before it can go out. */}
            {overwriteTarget && changelogSupported && (
              <div className="mt-4 rounded-md border p-3 space-y-2">
                <div className="flex items-start gap-2">
                  <ScrollText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-label font-medium">{t(($) => $.game.publish.changelogEntry)}</p>
                    <Hint>{t(($) => $.game.publish.changelogEntryHint)}</Hint>
                  </div>
                </div>

                {changelogDraft ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="min-w-0 truncate text-label">{changelogDraft.title}</span>
                    <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setEntryOpen(true)}>
                      {t(($) => $.game.publish.editEntry)}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                      {t(($) => $.game.publish.removeEntry)}
                    </Button>
                  </div>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => setEntryOpen(true)}>
                    {t(($) => $.game.publish.describeChanges)}
                  </Button>
                )}
              </div>
            )}

            {kind === 'mascot' && (
              <div className="mt-4 space-y-2" data-testid="mascot-publish-thumbnail">
                <p className="text-label font-medium">{t(($) => $.game.publish.thumbnail)}</p>
                <Hint>{t(($) => $.game.publish.thumbnailHint)}</Hint>
                {mascotLooks && mascotLooks.expressions.length > 0 && (
                  <div className="space-y-1">
                    <Label htmlFor="publish-mascot-expression" className="text-label">{t(($) => $.game.publish.expression)}</Label>
                    <Select
                      value={thumbnailExpression ?? INITIAL_EXPRESSION}
                      onValueChange={(value) => { void chooseExpression(value === INITIAL_EXPRESSION ? null : value); }}
                    >
                      <SelectTrigger id="publish-mascot-expression" className="w-56"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={INITIAL_EXPRESSION}>{t(($) => $.game.publish.initialLookOwn)}</SelectItem>
                        {mascotLooks.expressions.map((expression) => (
                          <SelectItem key={expression.id} value={expression.id}>{expression.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <ImageUpload
                  id="publish-mascot-thumbnail"
                  value={thumbnailOverride ?? expressionThumbnail ?? payload?.thumbnail ?? null}
                  onFile={(file) => { void blobToDataUrl(file).then((data) => { if (mountedRef.current) setThumbnailOverride(data); }); }}
                  onChange={(value) => { if (value === '') setThumbnailOverride(null); }}
                />
                {thumbnailOverride && (
                  <Button size="sm" variant="ghost" onClick={() => setThumbnailOverride(null)}>{t(($) => $.game.publish.useInitialLook)}</Button>
                )}
              </div>
            )}

            {kind === 'world' && (
              <LinkedContentSection
                rows={links.linkedRows}
                onChange={links.setLinkedRows}
                disabled={isPublishing}
              />
            )}

            {offersCompatibility(kind) && (
              <CompatibleWorldsSection
                visibility={links.visibility}
                onVisibilityChange={links.setVisibility}
                rows={links.compatRows}
                onRowsChange={links.setCompatRows}
                disabled={isPublishing}
                kind={kind}
                declared={kind === 'prompt'}
              />
            )}

            {/* Inside the scroll: with its schedule open it is taller than a short window. */}
            {showSupporterCard && (
              <SupporterOnlyCard
                // The server refuses a Supporter-only listing in a contest, so the two switches exclude each other.
                checked={supporterOnly} onCheckedChange={(next) => { setSupporterOnly(next); if (next) setEnterContest(false); }}
                days={supporterDaysText} onDaysChange={(tier, next) => setSupporterDaysText((prev) => ({ ...prev, [tier]: next }))}
                goPublic={supporterGoPublic} onGoPublicChange={setSupporterGoPublic} plan={supporterPlan}
              />
            )}
          </div>
        </ScrollArea>

        {/* Hidden rather than disabled when there is no contest, this isn't a world, or some other
            listing is being replaced — a control nobody can use explains nothing. Pinned below the
            scrolling list so a long overwrite list can never push the opt-in out of sight. */}
        {showContestCard && contest && (
          <ContestEntryCard
            contest={contest}
            checked={enterContest}
            onCheckedChange={(next) => { setEnterContest(next); if (next) setSupporterOnly(false); }}
            enteredName={enteredName}
            readOnly={updatingEntry}
            onWithdraw={existingEntry && enteredId
              ? () => withdrawal.ask({ id: enteredId, name: enteredName ?? t(($) => $.game.publish.unnamedEntryStart) })
              : undefined}
            withdrawing={withdrawal.busy}
            error={contestError || null}
          />
        )}

        {/* The world is still unpublished: every source it requires has to exist first. Pinned below the
            scrolling list, because the button beside it is what acts on this. */}
        {links.sourceFailures.length > 0 && (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-label space-y-1">
            <p className="font-medium">{copy.notPublished}</p>
            <ul className="text-meta text-muted-foreground space-y-0.5">
              {links.sourceFailures.map((failure) => (
                <li key={failure.name}>{t(($) => $.game.publish.sourceFailure, { name: failure.name, message: failure.message })}</li>
              ))}
            </ul>
            <Meta as="p">
              <Trans t={t} i18nKey={($) => $.game.publish.selectRetry} components={{ strong: <strong /> }} />
            </Meta>
          </div>
        )}

        {/* Warn, don't block: the author may know, or may be publishing a draft. But this is the one moment
            the breakage lands on other people, so it says so plainly rather than only badging the editor. */}
        {expiringCount > 0 && (
          <div className="flex items-start gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-label">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-600 dark:text-amber-500" />
            <p>
              {expiringCount === 1
                ? t(($) => $.game.publish.expiringOneImage)
                : t(($) => $.game.publish.expiringImages, { count: expiringCount })}
            </p>
          </div>
        )}

        <DialogFooter className="flex flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isPublishing}>
            {t(($) => $.shared.buttons.cancel)}
          </Button>

          <Button
            onClick={handlePublish}
            // `links.ready` is false while the dialog is still reading what this publish declares.
            // Publishing then would deliver relationship choices the author never saw.
            disabled={isPublishing || !payload || policies.showBlockedNotice || !links.ready || supporterDaysInvalid}
          >
            {isPublishing
              ? t(($) => $.game.publish.publishing)
              : links.sourceFailures.length > 0
                ? t(($) => $.game.publish.retry)
                : showContestCard && enterContest ? t(($) => $.game.publish.publishAndEnter)
                  : publishesSupporterOnly ? t(($) => $.game.publish.publishSupporterOnly) : t(($) => $.game.publish.publish)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

      {/* Siblings of the publish dialog, not children of it. Nested inside its root, a closed popup
          never finished unmounting — both dialogs sat at `data-state="closed"` and stayed on screen. */}
      {policies.gate && (
        <PolicyDialog
          open={showGate}
          title={policies.gate.title}
          body={policies.gate.body}
          confirmLabel={t(($) => $.game.publish.accept)}
          cancelLabel={t(($) => $.game.publish.decline)}
          busy={isAccepting}
          onConfirm={handleGateAccept}
          onCancel={handleGateDecline}
        />
      )}

      {policies.tagNotice && (
        <PolicyDialog
          open={tagNoticeOpen}
          title={policies.tagNotice.title}
          body={policies.tagNotice.body}
          confirmLabel={t(($) => $.game.publish.continue)}
          cancelLabel={t(($) => $.shared.buttons.cancel)}
          busy={isPublishing}
          onConfirm={() => { setTagNoticeOpen(false); publish(pendingTarget); }}
          // Backing out abandons this upload only — nothing is blocked and the acceptance stands.
          onCancel={() => setTagNoticeOpen(false)}
        />
      )}

      {/* The same popup the changelog tab uses, so writing an entry is one familiar act wherever it
          starts. Here it only hands the draft back — nothing is sent until the update is up. */}
      <ChangelogEntryDialog
        open={changelogOpen}
        onOpenChange={setEntryOpen}
        entry={changelogDraft}
        submitLabel={t(($) => $.game.publish.attachToUpdate)}
        description={t(($) => $.game.publish.attachDescription)}
        onSubmit={setDraft}
      />

      {withdrawal.dialog}
    </>
  );
}
