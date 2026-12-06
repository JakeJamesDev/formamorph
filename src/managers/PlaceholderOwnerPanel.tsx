import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { OWNER_ICONS } from '@/components/prompt/OwnerHeading';
import { Button } from '@/components/ui/button';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import type { PlaceholderOwnerKind, PlaceholderOwnerRef } from '@/lib/placeholderHomes';
import type { Placeholder } from '@/types';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import { HintInfo } from '@/components/SettingsRows';
import { i18n } from '@/i18n/instance';

/** The ⓘ body beside the owner's name. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its panel; a reload costs nothing here
export const ownerPlaceholdersInfo = (): string => i18n.t(($) => $.editor.placeholderOwnerPanel.ownerPlaceholdersInfo);

/** The open button's text for an owner kind. */
function openOwnerLabel(kind: PlaceholderOwnerKind): string {
  switch (kind) {
    case 'entity': return i18n.t(($) => $.editor.placeholderOwnerPanel.openEntity);
    case 'item': return i18n.t(($) => $.editor.placeholderOwnerPanel.openItem);
    case 'dictionary': return i18n.t(($) => $.editor.placeholderOwnerPanel.openDictionary);
  }
}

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
  const { t } = useTranslation('editor');
  const Icon = OWNER_ICONS[owner.kind];
  return (
    <div className="space-y-3">
      <ListDetailFirstRow align="center">
        <div className="flex items-center gap-2 text-label font-medium">
          <Icon className="h-4 w-4 shrink-0" />
          <PlaceholderText text={owner.name} placeholders={placeholders} />
          <HintInfo field={t(($) => $.editor.placeholderOwnerPanel.placeholdersField)}>{ownerPlaceholdersInfo()}</HintInfo>
        </div>
      </ListDetailFirstRow>
      <Button variant="outline" size="sm" onClick={onOpen}>
        <ExternalLink className="mr-2 h-4 w-4" />
        {openOwnerLabel(owner.kind)}
      </Button>
    </div>
  );
};

export default PlaceholderOwnerPanel;
