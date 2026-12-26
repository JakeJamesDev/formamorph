import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatList } from '@/i18n/formatLocale';
import { useTraitStore } from '@/contexts/TraitStoreContext';
import { RequirementsField } from '@/components/editor/RequirementsField';
import { conditionClauses, isBlueprintTrait, ownerHolding, conditionOptions, type ClauseHost } from '@/lib/traitGates';
import { SELF_ENTITY } from '@/lib/portableTraits';
import { isAlwaysOn } from '@/lib/traitEffects';
import { joinAnd, summarizeRequirements } from '@/lib/requirementSummary';
import { conditionTargets } from '@/lib/conditionTargets';
import type { Trait, Condition, Requirement } from '@/types';
import { Hint } from '@/components/ui/typography';

/**
 * The Requirements read back as Needs, then Plus One Of (Needs One Of with no Needs line), then Blocked By last, so
 * "plus" never follows a blocker list.
 */
export function RequirementsSummaryText({ requirements, name }: { requirements: Requirement[]; name: (c: Condition) => string }) {
  const { t } = useTranslation('editor');
  const summary = summarizeRequirements(requirements);
  if (!summary) return <Hint>{t(($) => $.editor.traitRequiresField.alwaysAvailable)}</Hint>;
  const names = (list: Condition[]) => list.map(name);
  const blocked = names(summary.blocked);
  return (
    <Hint as="div" data-requirements-summary="" className="space-y-0.5">
      {summary.needs.length > 0 && <p><span className="font-medium text-foreground">{t(($) => $.editor.traitRequiresField.needs)}</span> {joinAnd(names(summary.needs))}</p>}
      {summary.options.length > 0 && (
        <>
          <p className="font-medium text-foreground">{summary.needs.length ? t(($) => $.editor.traitRequiresField.plusOneOf) : t(($) => $.editor.traitRequiresField.needsOneOf)}</p>
          <ul className="list-disc pl-5">
            {summary.options.map((option, i) => {
              const needs = joinAnd(names(option.needs));
              const blockers = option.blocked.length ? joinAnd(names(option.blocked)) : '';
              const line = !blockers ? needs
                : needs ? t(($) => $.editor.traitRequiresField.optionNeedsBlockedBy, { needs, blockers })
                  : t(($) => $.editor.traitRequiresField.optionBlockedBy, { blockers });
              // Options have no ids; the list is rebuilt from the Requirements on every render.
              return <li key={i}>{line}</li>;
            })}
          </ul>
        </>
      )}
      {blocked.length > 0 && (
        <p><span className="font-medium text-foreground">{t(($) => $.editor.traitRequiresField.blockedBy)}</span> {formatList(blocked, blocked.length === 2 ? 'conjunction' : 'unit')}</p>
      )}
    </Hint>
  );
}

/** `clausesOf` reading a library entity's portable self-reference as the entity that holds the trait. */
const selfBound = (clausesOf: ReturnType<typeof conditionClauses>, ownerId: string | null): ReturnType<typeof conditionClauses> =>
  (ownerId === null ? clausesOf : (condition, view) => {
    if (condition.kind === 'playingAs' && condition.id === SELF_ENTITY) return clausesOf({ ...condition, id: ownerId }, view);
    if ('owner' in condition && condition.owner?.kind === 'entity' && condition.owner.id === SELF_ENTITY) {
      // The spread loses the union's discriminant link; the kind and its fields are unchanged.
      return clausesOf({ ...condition, owner: { ...condition.owner, id: ownerId } } as Condition, view);
    }
    return clausesOf(condition, view);
  });

/**
 * The trait panel's Requires field: the trait's Requirements over the trait store. `ownerId` names the
 * owner whose sentences the Requirements read, for a link whose Requirements differ from its original's; without it, the first
 * owner holding the trait.
 */
export function TraitRequiresField({ trait, onChange, onOpen, opens, ownerId, labelAside }: {
  trait: Trait;
  onChange: (requires: Requirement[]) => void;
  onOpen: (condition: Condition) => void;
  opens?: (condition: Condition) => boolean;
  ownerId?: string;
  labelAside?: ReactNode;
}) {
  const { t } = useTranslation('editor');
  const { gateInput, placeholders, offWorld } = useTraitStore();
  const { targets, options, clausesOf, clauseHost } = useMemo(() => {
    // A link's owner when the input holds it, else the first owner holding the trait.
    const linked = ownerId !== undefined ? gateInput.owners.find((o) => o.id === ownerId) : undefined;
    const hostOwnerId = linked?.id ?? ownerHolding(gateInput, trait.id)?.id ?? null;
    const owner = hostOwnerId === null ? undefined : gateInput.owners.find((o) => o.id === hostOwnerId);
    const blueprint = hostOwnerId === null && isBlueprintTrait(gateInput, trait.id);
    const host: ClauseHost = hostOwnerId !== null ? { kind: 'entity', id: hostOwnerId, name: owner?.name } : { kind: blueprint ? 'blueprint' : 'world' };
    return {
      targets: conditionTargets(gateInput, host, trait.id),
      options: conditionOptions(gateInput),
      clausesOf: selfBound(conditionClauses(gateInput, 'ui'), hostOwnerId),
      clauseHost: host,
    };
  }, [gateInput, trait.id, ownerId]);

  return (
    <RequirementsField
      requirements={trait.requires ?? []}
      targets={targets}
      options={options}
      clausesOf={clausesOf}
      clauseHost={clauseHost}
      placeholders={placeholders}
      offWorld={offWorld}
      onChange={onChange}
      onOpen={onOpen}
      opens={opens}
      labelAside={labelAside}
      emptyLabel={isAlwaysOn(trait) ? t(($) => $.editor.traitRequiresField.alwaysOn) : t(($) => $.editor.traitRequiresField.alwaysAvailable)}
    />
  );
}
