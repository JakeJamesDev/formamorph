import type { SurfaceIdName } from '@/components/ui/surface';
import { ENTITY_PANEL_TABS, type EntityPanelTab } from '@/views/entityPanelTabs';
import { ENTITY_FIELDS } from './entityFields';
import { tabbedFacts } from './fieldTable';
import { statPage } from './statKind';
import { traitPage } from './traitKind';
import type { FocusPlaces, WorldKind } from './worldKind';

export const entityKind: WorldKind<FocusPlaces> = {
  name: 'Entity',
  tabs: ENTITY_PANEL_TABS,
  focus: {
    noun: 'entity',
    ledgers: ['worldEditorEntity', 'entityEditorEntity'],
    // The library editor's own tabs show its one entity.
    tabs: {
      'worldEditor.openings': 'openings',
      'entityEditor.entity': null,
      'entityEditor.traits': 'traits',
      'entityEditor.stats': 'stats',
      'entityEditor.placeholders': 'placeholders',
    } satisfies Partial<Record<SurfaceIdName, EntityPanelTab | null>>,
  },
  pages: (page) => page.world.entities.flatMap((entity) => [
    page.page('entity', { id: entity.id, name: entity.name, kindLine: 'Entity', body: tabbedFacts(ENTITY_FIELDS, entity, page) }),
    ...(entity.stats ?? []).map((stat) => statPage(page, stat, entity.name)),
    ...(entity.traits ?? []).map((trait) => traitPage(page, trait, entity.name)),
  ]),
  open: (id, editor) => editor.select('entities', id),
};
