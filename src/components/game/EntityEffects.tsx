import { useTranslation } from 'react-i18next';
import { useGameplay } from '@/contexts/GameplayContext';
import { playsAs } from '@/lib/owners';
import { useEntityTextResolver } from '@/lib/usePlaceholderResolver';
import type { Entity } from '@/types';
import { EffectRows } from './modifiers/EffectsTab';
import { PanelSubheader } from './PanelOwnerCard';
import { useModifierBreakdowns } from './useModifierBreakdowns';

/** The held named Effects of an entity, or the player's when it is the played one. Draws nothing when it holds none. */
export function EntityEffects({ entity }: { entity: Entity }) {
  const { t } = useTranslation('play');
  const { personaRef } = useGameplay();
  const resolveEntityText = useEntityTextResolver();
  const { effectRowsOf, playerHolders } = useModifierBreakdowns();
  const rows = effectRowsOf(playsAs(entity, personaRef) ? playerHolders : [entity.id], (text) => resolveEntityText(entity, text));
  if (rows.length === 0) return null;
  return (
    <section aria-label={t(($) => $.play.effects.ownerLabel, { name: entity.name })}>
      <PanelSubheader>{t(($) => $.play.effects.label)}</PanelSubheader>
      <EffectRows rows={rows} />
    </section>
  );
}
