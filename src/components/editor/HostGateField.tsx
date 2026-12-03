import { useMemo, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { BLUEPRINT_RULE_HOST, HostRuleRows, LOCATION_RULE_HOST, PLAYER_RULE_HOST, useEntityRuleHost, type RuleHost } from '@/components/editor/ImageRuleCog';
import { useGameData } from '@/contexts/GameDataContext';
import { ownGateIds, selfLocked, statSelfLocked, type StatHolder } from '@/lib/inPlayGates';
import { resolvedEntityStats } from '@/lib/statLinks';
import type { Entity, Stat, TraitRequirementRow } from '@/types';

/** The ⓘ body beside an entity's Enabled gate. */
export const ENTITY_ENABLED_INFO = `Keeps this entity on while any requirement is met

- While it's off, the player and the AI never see it, and it pauses
- A condition with no owner checks this entity
- The entity the player plays is always on`;

/** The ⓘ body beside a location's Enabled gate. */
export const LOCATION_ENABLED_INFO = 'Keeps this location and those inside it on while any requirement is met. A location above can still turn it off.';

/** The ⓘ body beside a location's Unlocked gate. */
export const LOCATION_UNLOCKED_INFO = `Lets the player travel here and to the locations inside while any requirement is met. A location above can still lock it.

A player already inside can move around and leave, except into a location with its own lock. A script can still move the player in.`;

/** A gate's Requirement Rows on `host`, such as an entity's or a location's Enabled gate, with an optional
 *  warning under it. */
export function HostGateField({ host, rows, onChange, label, info, labelAside, emptyLabel, warning }: {
  host: RuleHost;
  rows: TraitRequirementRow[];
  onChange: (rows: TraitRequirementRow[]) => void;
  label: string;
  /** The ⓘ body beside the label. */
  info?: string;
  labelAside?: ReactNode;
  /** What no rows means. */
  emptyLabel?: string;
  warning?: ReactNode;
}) {
  return (
    <div data-host-gate="" className="space-y-2">
      <HostRuleRows host={host} rows={rows} onChange={onChange} label={label} info={info} labelAside={labelAside} emptyLabel={emptyLabel} />
      {warning && (
        <p role="status" data-host-gate-warning="" className="flex items-start gap-1 text-helper text-warning">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          {warning}
        </p>
      )}
    </div>
  );
}

/** An entity's Enabled gate, warning when its rows read only the entity's own traits and stats (Q48). */
export function EntityEnabledField({ entity, onChange }: { entity: Entity; onChange: (entity: Entity) => void }) {
  const { stats, statGroups } = useGameData();
  const host = useEntityRuleHost(entity.id);
  const locked = useMemo(
    () => selfLocked(entity.id, entity.enabledWhen, ownGateIds(entity, resolvedEntityStats({ stats, statGroups }, entity))),
    [entity, stats, statGroups],
  );
  const rows = entity.enabledWhen ?? [];
  if (!host) return null;
  const write = (next: TraitRequirementRow[]) => {
    const { enabledWhen: _old, ...rest } = entity;
    onChange(next.length ? { ...rest, enabledWhen: next } : rest);
  };
  return (
    <HostGateField
      host={host}
      rows={rows}
      onChange={write}
      label="Enabled"
      info={ENTITY_ENABLED_INFO}
      emptyLabel="Always on"
      warning={locked && 'These requirements check only this entity’s own traits and stats, which pause while it’s off. Once it turns off, it can’t turn back on.'}
    />
  );
}

interface LocationGateProps {
  rows: TraitRequirementRow[];
  /** The name of the nearest location above with rows for the same gate. */
  follows?: string;
  onChange: (rows: TraitRequirementRow[]) => void;
}

const followsLabel = (follows: string | undefined, none: string) => (follows ? `Follows ${follows}` : none);

/** A location's Enabled gate. A Condition with no owner reads the played persona (Q29). */
export function LocationEnabledField({ rows, follows, onChange }: LocationGateProps) {
  return (
    <HostGateField
      host={LOCATION_RULE_HOST}
      rows={rows}
      onChange={onChange}
      label="Enabled"
      info={LOCATION_ENABLED_INFO}
      emptyLabel={followsLabel(follows, 'Always on')}
    />
  );
}

/** A location's Lock gate: the player may travel in while any row holds (Q3). A Condition with no owner reads the
 *  played persona. */
export function LocationLockField({ rows, follows, onChange }: LocationGateProps) {
  return (
    <HostGateField
      host={LOCATION_RULE_HOST}
      rows={rows}
      onChange={onChange}
      label="Unlocked"
      info={LOCATION_UNLOCKED_INFO}
      emptyLabel={followsLabel(follows, 'Never locked')}
    />
  );
}

/** A stat's Enabled gate, warning when its rows read only the stat itself. */
export function StatEnabledField({ stat, holder, onChange, labelAside }: {
  stat: Pick<Stat, 'id' | 'enabledWhen'>;
  holder: StatHolder;
  onChange: (rows: TraitRequirementRow[]) => void;
  /** Beside the label, such as a Link's Reset. */
  labelAside?: ReactNode;
}) {
  const entityId = holder.kind === 'entity' ? holder.id : undefined;
  const entityHost = useEntityRuleHost(entityId);
  const host = holder.kind === 'player' ? PLAYER_RULE_HOST : holder.kind === 'blueprint' ? BLUEPRINT_RULE_HOST : entityHost;
  const rows = stat.enabledWhen ?? [];
  const locked = useMemo(() => statSelfLocked(stat.id, holder, stat.enabledWhen), [stat.id, stat.enabledWhen, holder]);
  if (!host) return null;
  return (
    <HostGateField
      host={host}
      rows={rows}
      onChange={onChange}
      label="Enabled"
      labelAside={labelAside}
      emptyLabel="Always active"
      warning={locked && 'These requirements check only this stat, which pauses while it’s inactive. Once it turns off, it can’t turn back on.'}
    />
  );
}
