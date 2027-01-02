import type { ComponentProps } from 'react';
import { TutorialPopover } from '@/components/TutorialPopover';
import { useTourAnchor } from '@/lib/authoringTour/useTourAnchor';

type OfferProps = Pick<ComponentProps<typeof TutorialPopover>, 'entry' | 'nav' | 'onPrimary'>;

/** The Authoring Tour offer on its field. It follows the field itself, so finding it redraws the offer alone. */
export function TourOffer({ anchorName, ...offer }: OfferProps & { anchorName: string | null }) {
  const anchor = useTourAnchor(anchorName);
  return <TutorialPopover {...offer} anchor={anchor} align="start" />;
}
