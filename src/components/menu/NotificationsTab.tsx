import type { ReactElement } from "react";
import { i18n } from "@/i18n/instance";
import { Trans, useTranslation } from "react-i18next";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { toastError } from "@/lib/linkToast";
import { ChevronDown, ChevronRight, UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/UserAvatar";
import { UserName } from "@/components/UserName";
import type { CatalogKind } from "@/lib/catalogKinds";
import { formatServerDateTime } from "@/lib/serverDate";
import UserService from "@/services/UserService";
import type { FeedItem, FollowedUser } from "@/types";
import { Tip } from "@/components/ui/tooltip";
import { Meta } from "@/components/ui/typography";

interface NotificationsTabProps {
  /** Whether the tab is visible; opening it is what reads the feed, which marks it read. */
  active: boolean;
  /** Fired once the feed has been read, so the badge outside drops its share. */
  onRead?: () => void;
  /** Opens the listing a row is about. Absent leaves the rows as plain text. */
  onOpenListing?: (item: FeedItem) => void;
}

/** One feed row's sentence, one per event and kind, with the author's name and the listing as tags. */
function FeedSentence({ item, user, listing }: { item: FeedItem; user: ReactElement; listing: ReactElement }) {
  const { t } = useTranslation('game');
  const components = { user, listing };
  const published = item.event === 'published';
  switch (item.kind as CatalogKind) {
    case 'world': return published
      ? <Trans t={t} i18nKey={($) => $.game.notificationsTab.publishedWorld} components={components} />
      : <Trans t={t} i18nKey={($) => $.game.notificationsTab.updatedWorld} components={components} />;
    case 'entity': return published
      ? <Trans t={t} i18nKey={($) => $.game.notificationsTab.publishedEntity} components={components} />
      : <Trans t={t} i18nKey={($) => $.game.notificationsTab.updatedEntity} components={components} />;
    case 'dictionary': return published
      ? <Trans t={t} i18nKey={($) => $.game.notificationsTab.publishedDictionary} components={components} />
      : <Trans t={t} i18nKey={($) => $.game.notificationsTab.updatedDictionary} components={components} />;
    case 'model': return published
      ? <Trans t={t} i18nKey={($) => $.game.notificationsTab.publishedModel} components={components} />
      : <Trans t={t} i18nKey={($) => $.game.notificationsTab.updatedModel} components={components} />;
    case 'mascot': return published
      ? <Trans t={t} i18nKey={($) => $.game.notificationsTab.publishedMascot} components={components} />
      : <Trans t={t} i18nKey={($) => $.game.notificationsTab.updatedMascot} components={components} />;
    case 'prompt': return published
      ? <Trans t={t} i18nKey={($) => $.game.notificationsTab.publishedPrompt} components={components} />
      : <Trans t={t} i18nKey={($) => $.game.notificationsTab.updatedPrompt} components={components} />;
    default: return published
      ? <Trans t={t} i18nKey={($) => $.game.notificationsTab.publishedOther} values={{ kind: item.kind.toLowerCase() }} components={components} />
      : <Trans t={t} i18nKey={($) => $.game.notificationsTab.updatedOther} values={{ kind: item.kind.toLowerCase() }} components={components} />;
  }
}

/**
 * What the accounts you follow have been up to.
 *
 * Opening the tab reads the feed, and reading it is what marks it read — there is nothing else that
 * could, since a row is a listing rather than a stored notification.
 */
export function NotificationsTab({ active, onRead, onOpenListing }: NotificationsTabProps) {
  const { t } = useTranslation('game');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [following, setFollowing] = useState<FollowedUser[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showFollowing, setShowFollowing] = useState(false);

  // Held in a ref rather than closed over: this callback bumps state in the host, so a host passing an
  // inline arrow would hand back a new identity every render — refetch, bump, re-render, refetch. That
  // loop only stops when the server does.
  const onReadRef = useRef(onRead);
  useEffect(() => { onReadRef.current = onRead; });

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const [feed, followed] = await Promise.all([
        UserService.fetchNotifications(),
        UserService.fetchFollowing(),
      ]);
      setItems(feed.items);
      setFollowing(followed);
      // The read has already landed by the time this resolves, so the badge outside is now stale.
      onReadRef.current?.();
    } catch (error) {
      toastError(error, i18n.t(($) => $.game.notificationsTab.loadFailed));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active) load();
  }, [active, load]);

  const unfollow = async (user: FollowedUser) => {
    try {
      await UserService.setFollowing(user.id, false);
      // Their rows go with them: the feed is a view over who you follow, not a stored list.
      setFollowing((prev) => prev.filter((u) => u.id !== user.id));
      setItems((prev) => prev.filter((item) => item.author.id !== user.id));
      toast.success(t(($) => $.game.notificationsTab.unfollowed, { name: user.username }));
    } catch (error) {
      toastError(error, t(($) => $.game.notificationsTab.unfollowFailed));
    }
  };

  return (
    <div className="py-4 space-y-4 min-w-0">
      <div className="rounded-md border">
        <button
          type="button"
          onClick={() => setShowFollowing((open) => !open)}
          className="flex w-full items-center gap-2 px-3 py-2 text-label font-medium hover:bg-muted/50"
          aria-expanded={showFollowing}
        >
          {showFollowing ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          {t(($) => $.game.notificationsTab.following, { following: following.length })}
        </button>

        {showFollowing && (
          <div className="border-t p-2 space-y-1">
            {following.length === 0 ? (
              <Meta as="p" className="px-1 py-2">
                <Trans t={t} i18nKey={($) => $.game.notificationsTab.followNobody} components={{ strong: <strong /> }} />
              </Meta>
            ) : following.map((user) => (
              <div key={user.id} className="flex items-center gap-2 rounded-md px-1 py-1 min-w-0">
                <UserAvatar username={user.username} avatarUrl={user.avatarUrl} supporter={user.supporter} size="sm" />
                {/* The stretch lives out here: the name is wrapped alongside its badge, so growing the
                    name itself would push the badge off the end of the row instead of filling it. */}
                <div className="flex-1 min-w-0">
                  <UserName userId={user.id} username={user.username} role={user.role} supporter={user.supporter} className="text-label text-left" />
                </div>
                <Tip tip={t(($) => $.game.notificationsTab.unfollow, { name: user.username })}>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    onClick={() => unfollow(user)}
                  >
                    <UserMinus className="h-4 w-4" />
                  </Button>
                </Tip>
              </div>
            ))}
          </div>
        )}
      </div>

      {isLoading && items.length === 0 ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : items.length === 0 ? (
        <Meta as="p" className="py-6 text-center">
          {following.length === 0
            ? t(($) => $.game.notificationsTab.emptyNoFollows)
            : t(($) => $.game.notificationsTab.empty)}
        </Meta>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-2 rounded-md border p-3 min-w-0">
              <UserAvatar username={item.author.username} avatarUrl={item.author.avatarUrl} supporter={item.author.supporter} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-label min-w-0">
                  <FeedSentence
                    item={item}
                    user={<UserName userId={item.author.id} username={item.author.username} role={item.author.role} supporter={item.author.supporter} className="font-medium" />}
                    listing={onOpenListing ? (
                    <button
                      type="button"
                      onClick={() => onOpenListing(item)}
                      className="font-medium underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm"
                      aria-label={t(($) => $.game.notificationsTab.openListing, { name: item.name })}
                    >
                      {t(($) => $.game.notificationsTab.quotedName, { name: item.name })}
                    </button>
                  ) : (
                    <span className="font-medium">{t(($) => $.game.notificationsTab.quotedName, { name: item.name })}</span>
                  )}
                  />
                </p>
                <Meta as="p">{formatServerDateTime(item.at)}</Meta>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
