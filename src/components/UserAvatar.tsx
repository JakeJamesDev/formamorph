import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { avatarHue, avatarInitial } from "@/lib/avatar";
import { serverAssetSrc } from "@/lib/serverAssets";
import { API_BASE_URL } from "@/lib/apiBase";
import { flairTier, supporterRing } from "@/lib/supporterFlair";
import type { SupporterFlair } from "@/types";

/** Named sizes rather than a free number: the same face appears at the same few scales throughout. */
const SIZES = {
  xs: 'h-5 w-5 text-[10px]',
  sm: 'h-6 w-6 text-xs',
  md: 'h-8 w-8 text-sm',
  lg: 'h-10 w-10 text-base',
  xl: 'h-16 w-16 text-2xl',
} as const;

export type AvatarSize = keyof typeof SIZES;

interface UserAvatarProps {
  /** Whose face this is. Drives the fallback letter and its color. */
  username: string | null | undefined;
  /** The `avatarUrl` from a server DTO, or null for somebody who has not set one. */
  avatarUrl?: string | null;
  size?: AvatarSize;
  /** Their Supporter Flair, as the server sent it. A tier draws the ring; null or absent draws none. */
  supporter?: SupporterFlair | null;
  className?: string;
}

/**
 * Somebody's profile image, or a colored initial when they have none.
 *
 * The fallback is a letter rather than a generic silhouette: a row of identical gray circles is harder
 * to read than no circles at all, while a stable per-name color makes a thread scannable at a glance.
 */
export function UserAvatar({ username, avatarUrl, size = 'sm', supporter, className }: UserAvatarProps) {
  // A broken image would otherwise leave a torn-page icon where a face should be. Keyed on the URL so a
  // replacement gets its own chance rather than inheriting the last one's failure.
  const [failed, setFailed] = useState<string | null>(null);
  const { t } = useTranslation('shared');

  const src = serverAssetSrc(avatarUrl, API_BASE_URL);
  const showImage = Boolean(src) && failed !== src;

  const tier = flairTier(supporter);

  // The sized box. With a tier it is a ringed wrapper and the face fills what the ring's gap leaves,
  // so the footprint on the page never changes and nothing extends past the element.
  const box = cn('shrink-0 rounded-full select-none', SIZES[size], tier && supporterRing(tier, size), className);
  const face = cn('rounded-full object-cover', tier ? 'h-full w-full' : box);

  const hue = avatarHue(username);

  const inner = showImage && src ? (
    <img
      src={src}
      // Read out as the person, not as "avatar" — the name beside it is often the same word, and a
      // screen reader saying it twice is noise.
      alt={username || t(($) => $.shared.userAvatar.profileImage)}
      loading="lazy"
      onError={() => setFailed(src)}
      className={face}
    />
  ) : (
    <span
      aria-hidden="true"
      className={cn(face, 'inline-flex items-center justify-center font-semibold text-white')}
      style={{ backgroundColor: `hsl(${hue} 45% 42%)` }}
    >
      {avatarInitial(username)}
    </span>
  );

  if (!tier) return inner;

  // Flex, not block: an inline face would sit on the parent's line-height and slide over the ring.
  return <span className={cn(box, 'inline-flex')}>{inner}</span>;
}
