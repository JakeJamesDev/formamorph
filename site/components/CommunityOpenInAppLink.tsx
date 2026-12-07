import { useTranslation } from 'react-i18next';
import { DoorOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { CommunityListing } from '../communityListing';

export function CommunityOpenInAppLink({ listing }: { listing: CommunityListing }) {
  const { t } = useTranslation('site');
  const params = new URLSearchParams({
    communityListingId: listing.id,
    communityListingKind: listing.kind,
  });

  return (
    <Button asChild variant="outline" className="shrink-0">
      <a href={`/play/?${params}`}>
        <DoorOpen className="mr-2 h-4 w-4" />{' '}{t(($) => $.site.community.openInApp)}
      </a>
    </Button>
  );
}
