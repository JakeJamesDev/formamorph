import { useMemo } from 'react';
import { useGameView, useGameViewSetter } from '@/contexts/useGameViewSlice';
import { visibleImages } from './imageVisibility';
import { useViewedGates } from './useViewedGates';
import { useMediaList } from './useMediaList';
import { useViewedMediaOverrides } from './useMediaOverrides';
import { useSlotStepper } from './useSlotStepper';
import type { Entity } from '@/types';

/**
 * One entity's visible images on the turn on screen, its position among them, and the way to move it, ready to
 * hand to `EntityVisual`. The stored index is an author-order slot held in gameplay state, so a panel and the
 * zoom viewer page together and reopening a panel returns to the image you were on. Session-only.
 */
export function useEntityGallery(entity?: Pick<Entity, 'id' | 'images'> | null) {
  const entityImageIndex = useGameView('entityImageIndex');
  const setEntityImageIndex = useGameViewSetter('entityImageIndex');
  const { gateInput: input } = useViewedGates();
  const media = useMediaList();
  const overrides = useViewedMediaOverrides();
  const visible = useMemo(
    () => (entity ? visibleImages(entity, input, media, overrides.entityPicture(entity.id)) : []), [entity, input, media, overrides],
  );
  const images = useMemo(() => visible.map((img) => img.data), [visible]);
  const { position, onStep } = useSlotStepper(entity?.id, visible, entityImageIndex, setEntityImageIndex);

  return { images, imageIndex: position, onImageStep: onStep };
}
