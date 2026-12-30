import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TriangleAlert } from 'lucide-react';
import { BLUEPRINT_RULE_HOST, HostRuleRequirements, LOCATION_RULE_HOST, PLAYER_RULE_HOST, useEntityRuleHost, type RuleHost } from '@/components/editor/ImageRuleCog';
import { useAuthoredWorld } from '@/contexts/authoredWorldStore';
import { i18n } from '@/i18n/instance';
import { ownGateIds, selfLocked, statSelfLocked, type StatHolder } from '@/lib/inPlayGates';
import { resolvedEntityStats } from '@/lib/statLinks';
import type { Entity, Stat, Requirement } from '@/types';

/** The ⓘ body beside an entity's Enabled gate. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its gates; a reload costs nothing here
export const entityEnabledInfo = (): string => i18n.t(($) => $.editor.hostGateField.entityEnabledInfo);

/** The ⓘ body beside a location's Enabled gate. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its gates; a reload costs nothing here
export const locationEnabledInfo = (): string => i18n.t(($) => $.editor.hostGateField.locationEnabledInfo);

/** The ⓘ body beside a location's Unlocked gate. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its gates; a reload costs nothing here
export const locationUnlockedInfo = (): string => i18n.t(($) => $.editor.hostGateField.locationUnlockedInfo);

/** A gate's Requirements on `host`, such as an entity's or a location's Enabled gate, with an optional
 *  warning under it. */
export function HostGateField({ host, requirements, onChange, label, info, labelAside, emptyLabel, warning }: {
  host: RuleHost;
  requirements: Requirement[];
  onChange: (requirements: Requirement[]) => void;
  label: string;
  /** The ⓘ body beside the label. */
  info?: string;
  labelAside?: ReactNode;
  /** What no Requirements means. */
  emptyLabel?: string;
  warning?: ReactNode;
}) {
  return (
    <div data-host-gate="" className="space-y-2">
      <HostRuleRequirements host={host} requirements={requirements} onChange={onChange} label={label} info={info} labelAside={labelAside} emptyLabel={emptyLabel} />
      {warning && (
        <p role="status" data-host-gate-warning="" className="flex items-start gap-1 text-helper text-warning">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          {warning}
        </p>
      )}
    </div>
  );
}

/** An entity's Enabled gate, warning when its Requirements read only the entity's own traits and stats (Q48). */
export function EntityEnabledField({ entity, onChange }: { entity: Entity; onChange: (entity: Entity) => void }) {
  const { t } = useTranslation('editor');
  const stats = useAuthoredWorld('stats');
  const statGroups = useAuthoredWorld('statGroups');
  const host = useEntityRuleHost(entity.id);
  const locked = useMemo(
    () => selfLocked(entity.id, entity.enabledWhen, ownGateIds(entity, resolvedEntityStats({ stats, statGroups }, entity))),
    [entity, stats, statGroups],
  );
  const requirements = entity.enabledWhen ?? [];
  if (!host) return null;
  const write = (next: Requirement[]) => {
    const { enabledWhen: _old, ...rest } = entity;
    onChange(next.length ? { ...rest, enabledWhen: next } : rest);
  };
  return (
    <HostGateField
      host={host}
      requirements={requirements}
      onChange={write}
      label={t(($) => $.editor.hostGateField.enabled)}
      info={t(($) => $.editor.hostGateField.entityEnabledInfo)}
      emptyLabel={t(($) => $.editor.hostGateField.alwaysOn)}
      warning={locked && t(($) => $.editor.hostGateField.entitySelfLocked)}
    />
  );
}

interface LocationGateProps {
  requirements: Requirement[];
  /** The name of the nearest location above with Requirements for the same gate. */
  follows?: string;
  onChange: (requirements: Requirement[]) => void;
}

/** A location's Enabled gate. A Condition with no owner reads the played persona (Q29). */
export function LocationEnabledField({ requirements, follows, onChange }: LocationGateProps) {
  const { t } = useTranslation('editor');
  return (
    <HostGateField
      host={LOCATION_RULE_HOST}
      requirements={requirements}
      onChange={onChange}
      label={t(($) => $.editor.hostGateField.enabled)}
      info={t(($) => $.editor.hostGateField.locationEnabledInfo)}
      emptyLabel={follows ? t(($) => $.editor.hostGateField.follows, { name: follows }) : t(($) => $.editor.hostGateField.alwaysOn)}
    />
  );
}

/** A location's Lock gate: the player may travel in while any Requirement holds (Q3). A Condition with no owner reads the
 *  played persona. */
export function LocationLockField({ requirements, follows, onChange }: LocationGateProps) {
  const { t } = useTranslation('editor');
  return (
    <HostGateField
      host={LOCATION_RULE_HOST}
      requirements={requirements}
      onChange={onChange}
      label={t(($) => $.editor.hostGateField.unlocked)}
      info={t(($) => $.editor.hostGateField.locationUnlockedInfo)}
      emptyLabel={follows ? t(($) => $.editor.hostGateField.follows, { name: follows }) : t(($) => $.editor.hostGateField.neverLocked)}
    />
  );
}

/** A stat's Enabled gate, warning when its Requirements read only the stat itself. */
export function StatEnabledField({ stat, holder, onChange, labelAside }: {
  stat: Pick<Stat, 'id' | 'enabledWhen'>;
  holder: StatHolder;
  onChange: (requirements: Requirement[]) => void;
  /** Beside the label, such as a Link's Reset. */
  labelAside?: ReactNode;
}) {
  const { t } = useTranslation('editor');
  const entityId = holder.kind === 'entity' ? holder.id : undefined;
  const entityHost = useEntityRuleHost(entityId);
  const host = holder.kind === 'player' ? PLAYER_RULE_HOST : holder.kind === 'blueprint' ? BLUEPRINT_RULE_HOST : entityHost;
  const requirements = stat.enabledWhen ?? [];
  const locked = useMemo(() => statSelfLocked(stat.id, holder, stat.enabledWhen), [stat.id, stat.enabledWhen, holder]);
  if (!host) return null;
  return (
    <HostGateField
      host={host}
      requirements={requirements}
      onChange={onChange}
      label={t(($) => $.editor.hostGateField.enabled)}
      labelAside={labelAside}
      emptyLabel={t(($) => $.editor.hostGateField.alwaysActive)}
      warning={locked && t(($) => $.editor.hostGateField.statSelfLocked)}
    />
  );
}
