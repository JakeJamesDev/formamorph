import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { MascotPiece } from '@/components/formaquestion/MascotPiece';
import { Button } from '@/components/ui/button';
import { Meta } from '@/components/ui/typography';
import { composeMascot, DEFAULT_MASCOT_RIG } from '@/lib/formaquestion/mascot';
import type { MascotSize } from '@/lib/formaquestion/mascotMask';
import { cn } from '@/lib/utils';

/** Morphie's drawn height in px; her width follows the base image's aspect. */
const MORPHIE_HEIGHT = 72;

/** The built-in engine card's words: the comparison with the model on the player's own computer. */
export const ENGINE_CARD_COPY = {
  get title() { return i18n.t(($) => $.game.road.engineCard.title); },
  get body() { return i18n.t(($) => $.game.road.engineCard.body); },
};

/** The offer in the story: under the latest narration, above the choices. It never takes focus. AI setup reuses it
 *  with its own words and no Not Now; the Character Mentions offer with its own action and its Show Me control in
 *  Morphie's place. With neither handler, no buttons show. */
export function StoryCard({
  onNotNow, onAction, actionLabel, ariaLabel = 'Formamorph AI', className, testId = 'story-card',
  media,
  title,
  body,
  children,
}: {
  onNotNow?: () => void;
  onAction?: () => void;
  actionLabel?: string;
  ariaLabel?: string;
  className?: string;
  testId?: string;
  title?: string;
  body?: string;
  /** Rows under the body, such as a download bar. */
  children?: ReactNode;
  /** Shown in Morphie's place. */
  media?: ReactNode;
}) {
  const { t } = useTranslation('game');
  const [base, setBase] = useState<MascotSize | null>(null);
  // Always the stock Morphie, whatever Mascot the player picks.
  const images = useMemo(() => composeMascot(DEFAULT_MASCOT_RIG, 'initial', null), []);
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      data-testid={testId}
      className={cn(
        'flex flex-col gap-3 rounded-lg border bg-card px-4 py-3 shadow-sm sm:flex-row sm:items-center',
        'animate-in fade-in slide-in-from-bottom-1 motion-reduce:animate-none',
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="shrink-0">
          {media ?? (
            <MascotPiece
              images={images}
              size={base && { w: Math.round((MORPHIE_HEIGHT * base.width) / base.height), h: MORPHIE_HEIGHT }}
              onBase={setBase}
            />
          )}
        </div>
        <div className="min-w-0">
          <div className="text-label font-semibold">{title ?? t(($) => $.game.road.storyCard.title)}</div>
          <Meta as="p">{body ?? t(($) => $.game.road.storyCard.body)}</Meta>
          {children}
        </div>
      </div>
      {/* Negative first, so the action sits on the right, and on top below `sm`. */}
      {(onNotNow || onAction) && (
        <div className="flex shrink-0 flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {onNotNow && <Button variant="ghost" size="sm" onClick={onNotNow}>{t(($) => $.game.road.storyCard.notNow)}</Button>}
          {onAction && <Button size="sm" onClick={() => onAction()}>{actionLabel ?? t(($) => $.game.road.seeLevels)}</Button>}
        </div>
      )}
    </div>
  );
}
