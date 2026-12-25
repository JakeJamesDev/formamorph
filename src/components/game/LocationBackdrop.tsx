import { useEffect, useRef, useState } from 'react';
import { PictureImg } from '@/components/PictureImg';
import { isLayeredPicture, type Picture } from '@/lib/layeredImages';

/** How long a new picture takes to fade in over the old one. */
export const BACKDROP_FADE_MS = 600;

type Shown = Picture | null | undefined;

interface Layer {
  id: number;
  /** Null is the theme color: the picture before or after the location has none. */
  image: Picture | null;
  fading: boolean;
}

/** Two pictures are one when they share an image, or share a Layered Image, whose Layers run their own transitions. */
const samePicture = (a: Shown, b: Shown) => {
  if (!a || !b) return !a && !b;
  if (isLayeredPicture(a) || isLayeredPicture(b)) return isLayeredPicture(a) && isLayeredPicture(b) && a.entryId === b.entryId;
  return a === b;
};

/** Resolves once the browser has decoded `image`; a failed or unsupported decode resolves too, so the picture still shows. */
function decoded(image: Picture): Promise<void> {
  const src = isLayeredPicture(image) ? image.canvas : image;
  if (typeof src !== 'string' || typeof Image === 'undefined') return Promise.resolve();
  const img = new Image();
  img.src = src;
  return typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
}

/**
 * The location image behind the game view.
 *
 * Image and fade sit on two stacked layers instead of one `background-image` shorthand on the view root, and
 * the image layer is promoted to its own compositor layer. That is what keeps typing cheap: sharing a layer
 * with the UI makes every repaint of a translucent surface above it — a caret in the Notes box, streaming
 * narration — re-render the source image. Raster art blits from cache, but vector art re-rasterizes, which
 * measured in the tens of milliseconds per keystroke on a complex SVG.
 *
 * Keeping the fade on its own layer matters for the same reason: folded into the image's background
 * shorthand, moving the overlay slider or toggling Hide UI would invalidate the image raster.
 *
 * A Layered Image draws its stack inside that same layer, covering the view and centered like the plain image.
 *
 * A different picture fades in over the old one once it has decoded. The old one stays at full strength below and
 * unmounts when the fade ends, so the theme color never shows through the middle. At rest one image layer remains,
 * and only opacity animates.
 */
export const LocationBackdrop = ({ image, mask, overlay, overlayHidden, instant = false, onChange }: {
  /** Background image URL, or a Layered Image's stack; absent paints nothing. */
  image: Picture | null | undefined;
  /** The picture's Weather Mask; a change in it alone is reported as a `cut`. */
  mask?: string;
  /** Alpha of the theme-colored fade over the image; 0 leaves the image untouched. */
  overlay: number;
  /** Drop the fade to reveal the raw image (the Hide UI toggle). */
  overlayHidden: boolean;
  /** A picture that changes now appears at once: the opening place, a loaded save, or reduced motion. */
  instant?: boolean;
  /** A change took effect: `cut` is already on screen, `fade` has just started. */
  onChange?: (mode: 'cut' | 'fade') => void;
}) => {
  const [layers, setLayers] = useState<Layer[]>(() => (image ? [{ id: 0, image, fading: false }] : []));
  const nextId = useRef(1);
  const token = useRef(0);
  const shownMask = useRef(mask);
  const latest = useRef({ layers, instant, onChange });
  useEffect(() => { latest.current = { layers, instant, onChange }; });

  // A decode that finishes after unmount must change nothing.
  useEffect(() => () => { token.current += 1; }, []);

  useEffect(() => {
    const { layers: now, instant: cut, onChange: notify } = latest.current;
    const current = now.at(-1)?.image;
    const mine = ++token.current;
    const maskChanged = mask !== shownMask.current;
    shownMask.current = mask;
    if (samePicture(image, current)) {
      // Another picture of the same Layered Image swaps inside its own layer.
      const swapped = !!image && !!current && image !== current;
      if (swapped) setLayers((ls) => ls.map((l, i) => (i === ls.length - 1 ? { ...l, image } : l)));
      if (swapped || maskChanged) notify?.('cut');
      return;
    }
    const put = (fading: boolean) => {
      setLayers((ls) => (fading ? [...ls, { id: nextId.current++, image: image ?? null, fading }] : (image ? [{ id: nextId.current++, image, fading }] : [])));
      notify?.(fading ? 'fade' : 'cut');
    };
    if (cut) {
      put(false);
      return;
    }
    // A picture still waiting to decode is dropped when a newer one arrives.
    if (!image) {
      put(true);
      return;
    }
    void decoded(image).then(() => { if (token.current === mine) put(true); });
  }, [image, mask]);

  // The newest picture settles: everything below it unmounts, and the theme color needs no layer of its own.
  const settle = (id: number) => setLayers((ls) => {
    const i = ls.findIndex((l) => l.id === id);
    if (i < 0) return ls;
    const kept = ls.slice(i).map((l) => (l.id === id ? { ...l, fading: false } : l));
    return kept.length === 1 && !kept[0].image ? [] : kept;
  });

  if (!layers.length) return null;
  return (
    <>
      {layers.map(({ id, image: shown, fading }) => {
        const stack = shown && isLayeredPicture(shown) ? shown : undefined;
        return (
          <div
            key={id}
            data-testid="location-backdrop-image"
            aria-hidden="true"
            className={stack ? 'absolute inset-0 -z-10 overflow-hidden' : `absolute inset-0 -z-10 ${shown ? 'bg-cover bg-center' : 'bg-background'}`}
            style={{
              ...(typeof shown === 'string' ? { backgroundImage: `url(${shown})` } : {}),
              transform: 'translateZ(0)',
              willChange: 'transform',
              ...(fading ? { animation: `backdrop-fade-in ${BACKDROP_FADE_MS}ms ease-out both` } : {}),
            }}
            onAnimationEnd={fading ? () => settle(id) : undefined}
          >
            {stack && <PictureImg src={stack} alt="" crop center className="h-full w-full" />}
          </div>
        );
      })}
      {!overlayHidden && overlay > 0 && layers.some((l) => l.image) && (
        <div
          data-testid="location-backdrop-overlay"
          aria-hidden="true"
          className="absolute inset-0 -z-[8]"
          style={{ backgroundColor: `hsl(var(--background) / ${overlay})` }}
        />
      )}
    </>
  );
};
