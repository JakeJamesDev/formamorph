import { useMemo } from 'react';
import { visibleLocationImages, visibleMapImages } from './imageVisibility';
import type { Picture } from './layeredImages';
import { maskEntry } from './weatherMask';
import { useViewedGates } from './useViewedGates';
import { useMediaList } from './useMediaList';
import { useViewedMediaOverrides } from './useMediaOverrides';
import { useSlotStepper } from './useSlotStepper';
import { useGameView, useGameViewSetter } from '@/contexts/useGameViewSlice';
import type { Base64Data, GameLocation, MapFrame, WorldOverview } from '@/types';

/** The picture play paints when there is no current location. */
export const DEFAULT_BACKGROUND = './default-background.jpg';

/** The location art on screen and the Weather Mask that limits the weather over it. */
export interface LocationBackdropView {
  picture: Picture | undefined;
  /** The shown slot's Mask entry data, or undefined for no slot mask or a missing entry. */
  mask: string | undefined;
  /** How many pictures pass their rules now. */
  count: number;
  /** Moves the shown picture by `by` among the visible ones, wrapping. */
  onStep: (by: number) => void;
}

/**
 * The backdrop for the turn on screen: the location's picked visible picture, else its first in author order,
 * nothing when none passes its rule (Q65), or the default background when there is no location. The pick is
 * session-only, as an entity's is.
 */
export function useLocationBackdrop(location: Pick<GameLocation, 'id' | 'images'> | null | undefined): LocationBackdropView {
  const locationImageIndex = useGameView('locationImageIndex');
  const setLocationImageIndex = useGameViewSetter('locationImageIndex');
  const { gateInput: input } = useViewedGates();
  const media = useMediaList();
  const overrides = useViewedMediaOverrides();
  const visible = useMemo(
    () => (location ? visibleLocationImages(location, input, media, overrides.locationPicture(location.id)) : []), [location, input, media, overrides],
  );
  const { position, onStep } = useSlotStepper(location?.id, visible, locationImageIndex, setLocationImageIndex);
  return useMemo(() => {
    if (!location) return { picture: DEFAULT_BACKGROUND, mask: undefined, count: 0, onStep };
    const shown = visible[position];
    return { picture: shown?.data, mask: shown && maskEntry(media, shown.weatherMask)?.data, count: visible.length, onStep };
  }, [location, visible, position, media, onStep]);
}

/** What the player's Map draws behind its boxes: the first visible image, in the shared frame (Q74, Q75). */
export interface MapBackdrop {
  data: Base64Data;
  frame: MapFrame;
  opacity: number;
}

/** The Map Background for the turn on screen, or nothing when no image passes its rule. */
export function useMapBackdrop(overview: Pick<WorldOverview, 'mapBackground' | 'mediaList'>): MapBackdrop | undefined {
  const { gateInput: input } = useViewedGates();
  const background = overview.mapBackground;
  return useMemo(() => {
    if (!background) return undefined;
    const data = visibleMapImages({ mapBackground: background, mediaList: overview.mediaList }, input)[0]?.data;
    return data ? { data, frame: background.frame, opacity: background.opacity } : undefined;
  }, [background, overview.mediaList, input]);
}
