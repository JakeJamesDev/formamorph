import { useTranslation } from 'react-i18next';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { playsAs } from '@/lib/owners';
import { useEntityTextResolver } from '@/lib/usePlaceholderResolver';
import type { Entity } from '@/types';
import { PanelSubheader } from './PanelOwnerCard';
import { SkillRows } from './skills/SkillsTab';
import { useSkillRows } from './useSkillRows';

/** The Skills of an entity, or the player's when it is the played one. Draws nothing when it holds none. */
export function EntitySkills({ entity }: { entity: Entity }) {
  const { t } = useTranslation('play');
  const personaRef = usePlaythroughSlice('personaRef');
  const resolveEntityText = useEntityTextResolver();
  const { rowsOf } = useSkillRows();
  const rows = rowsOf(playsAs(entity, personaRef) ? null : entity.id, (text) => resolveEntityText(entity, text));
  if (rows.length === 0) return null;
  return (
    <section aria-label={t(($) => $.play.skills.ownerLabel, { name: entity.name })}>
      <PanelSubheader>{t(($) => $.play.skills.label)}</PanelSubheader>
      <SkillRows rows={rows} />
    </section>
  );
}
