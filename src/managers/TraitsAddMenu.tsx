import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { ChevronRight, FilePlus, FolderPlus } from 'lucide-react';
import { BlueprintIcon } from '@/lib/elementIcons';
import { ListMenuRow } from '@/components/ListToolbar';
import { useListAdd } from '@/components/listToolbarHooks';
import { MENU_ROW } from '@/components/menuRow';
import { DrillSlide, type SlideFrom } from '@/components/DrillSlide';
import { OwnerList } from '@/managers/OwnerPicker';
import { ownerChoices } from '@/lib/ownerChoices';
import { useAuthoredWorld } from '@/contexts/authoredWorldStore';
import { blueprintsGroup } from '@/lib/traitTree';

/** What the + menu's drill-in adds to an entity. */
export type OwnedKind = 'trait' | 'group';

/** The drill-in row's label, which also heads the entity list it opens. */
function toEntityLabel(kind: OwnedKind): string {
  switch (kind) {
    case 'trait': return i18n.t(($) => $.editor.traitsAddMenu.addTraitToEntity);
    case 'group': return i18n.t(($) => $.editor.traitsAddMenu.addGroupToEntity);
  }
}

/**
 * The Traits tab's + menu: world adds, the drill-in to an entity, and the world's one-of system nodes.
 * Lives inside a `ListSearchToolbar` menu, so each add names its item from the search text. The drill-in's
 * level is menu state: closing the menu unmounts it and the next open starts at the top.
 */
export function TraitsAddMenu({
  advanced,
  onAddGroup, onAddTrait, onAddToEntity, onAddBlueprints,
}: {
  advanced: boolean;
  onAddGroup: (typed: string) => void;
  onAddTrait: (typed: string) => void;
  onAddToEntity: (kind: OwnedKind, entityId: string, typed: string) => void;
  onAddBlueprints: () => void;
}) {
  const { t } = useTranslation('editor');
  // Read here, so the toolbar redraws for them only while the menu is open.
  const entities = useAuthoredWorld('entities');
  const entityGroups = useAuthoredWorld('entityGroups');
  const hasBlueprints = !!blueprintsGroup(useAuthoredWorld('traitGroups'));
  const { add } = useListAdd();
  const [drilled, setDrilled] = useState<OwnedKind | null>(null);
  const [from, setFrom] = useState<SlideFrom>(null);
  const drill = (kind: OwnedKind | null) => { setDrilled(kind); setFrom(kind ? 'right' : 'left'); };
  // A drill-in row: its label heads the entity list it opens in place of the menu.
  const drillRow = (icon: ReactNode, kind: OwnedKind) => entities.length > 0 && (
    <button type="button" className={MENU_ROW} onClick={() => drill(kind)}>
      {icon} <span className="flex-1">{toEntityLabel(kind)}</span>
      <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
    </button>
  );
  return (
    <DrillSlide key={drilled ?? ''} from={from}>
      {drilled ? (
        <OwnerList
          choices={ownerChoices(entityGroups, entities)}
          label={t(($) => $.editor.traitsAddMenu.entities)}
          onPick={(id) => add((typed) => onAddToEntity(drilled, id, typed))}
          back={{ label: toEntityLabel(drilled), onBack: () => drill(null) }}
        />
      ) : (
        <>
          {advanced && <ListMenuRow icon={<FolderPlus className="h-4 w-4" />} label={t(($) => $.editor.traitsAddMenu.addGroup)} onAdd={onAddGroup} />}
          <ListMenuRow icon={<FilePlus className="h-4 w-4" />} label={t(($) => $.editor.traitsAddMenu.addTrait)} onAdd={onAddTrait} />
          {advanced && drillRow(<FolderPlus className="h-4 w-4" />, 'group')}
          {advanced && drillRow(<FilePlus className="h-4 w-4" />, 'trait')}
          {advanced && !hasBlueprints
            && <ListMenuRow icon={<BlueprintIcon className="h-4 w-4" />} label={t(($) => $.editor.traitsAddMenu.addBlueprintsGroup)} onAdd={onAddBlueprints} />}
        </>
      )}
    </DrillSlide>
  );
}
