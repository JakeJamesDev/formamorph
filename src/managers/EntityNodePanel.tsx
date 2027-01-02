import { useTranslation } from 'react-i18next';
import { ExternalLink } from 'lucide-react';
import { EntityIcon } from '@/lib/elementIcons';
import { useDerivedWorld } from '@/contexts/authoredWorldStore';
import { Button } from '@/components/ui/button';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import type { Entity } from '@/types';
import { ListDetailFirstRow } from '@/components/ui/list-detail';

/** The Traits and Stats tabs' panel for an entity node: the entity's name and a way to its editor. What it owns sits in
 *  the tree beside it, so the panel doesn't repeat it. */
export const EntityNodePanel = ({ entity, onOpenEntity }: { entity: Entity; onOpenEntity: () => void }) => {
  const { t } = useTranslation('editor');
  const placeholders = useDerivedWorld('allPlaceholders');
  return (
    <div className="space-y-4">
      <ListDetailFirstRow align="center">
        <div className="flex items-center gap-2 text-label font-medium">
          <EntityIcon className="h-4 w-4 shrink-0" aria-hidden />
          <PlaceholderText text={entity.name} placeholders={placeholders} />
        </div>
      </ListDetailFirstRow>
      <Button variant="outline" size="sm" onClick={onOpenEntity}>
        <ExternalLink className="mr-2 h-4 w-4" aria-hidden />
        {t(($) => $.editor.entityNodePanel.openEntity)}
      </Button>
    </div>
  );
};
