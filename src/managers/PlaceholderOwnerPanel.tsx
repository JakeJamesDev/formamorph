import { ExternalLink } from 'lucide-react';
import { OWNER_ICONS, OWNER_LABEL } from '@/components/prompt/OwnerHeading';
import { Button } from '@/components/ui/button';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import type { PlaceholderOwnerRef } from '@/lib/placeholderHomes';
import type { Placeholder } from '@/types';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import { HintInfo } from '@/components/SettingsRows';

/** The ⓘ body beside the owner's name. */
export const OWNER_PLACEHOLDERS_INFO = `The placeholders under this name belong to it

- Elsewhere in the world, each one reads as this name, then its own
- Drag one to the top of the list to share it with the whole world
- Drag a shared one here to make it belong to this name`;

/**
 * What the Placeholders tab shows for a selected owner node. The node is read off an entity or book, so
 * there is nothing to edit here: the panel names the owner and opens it where it is edited, which is also
 * where its Placeholders section lives.
 */
const PlaceholderOwnerPanel = ({ owner, placeholders, onOpen }: {
  owner: PlaceholderOwnerRef;
  placeholders: Placeholder[];
  onOpen: () => void;
}) => {
  const Icon = OWNER_ICONS[owner.kind];
  return (
    <div className="space-y-3">
      <ListDetailFirstRow align="center">
        <div className="flex items-center gap-2 text-label font-medium">
          <Icon className="h-4 w-4 shrink-0" />
          <PlaceholderText text={owner.name} placeholders={placeholders} />
          <HintInfo field="Placeholders">{OWNER_PLACEHOLDERS_INFO}</HintInfo>
        </div>
      </ListDetailFirstRow>
      <Button variant="outline" size="sm" onClick={onOpen}>
        <ExternalLink className="mr-2 h-4 w-4" />
        Open {OWNER_LABEL[owner.kind]}
      </Button>
    </div>
  );
};

export default PlaceholderOwnerPanel;
