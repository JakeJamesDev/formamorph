import { useContext, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { Eye, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RequirementRowsField } from '@/components/editor/RequirementRowsField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tip } from '@/components/ui/tooltip';
import { Hint } from '@/components/ui/typography';
import { useGameDataOptional } from '@/contexts/GameDataContext';
import { RuleSourceContext, useRuleSource } from '@/contexts/RuleSourceContext';
import { TraitStoreContext } from '@/contexts/TraitStoreContext';
import { labelPlaceholders } from '@/lib/placementLetters';
import { requirementTargets } from '@/lib/requirementTargets';
import { clauseText, conditionClauses, requirementOptions, type ClauseHost, type GateInput } from '@/lib/traitGates';
import { ruleText, shownWhileLine } from '@/lib/traitGateLine';
import { cn } from '@/lib/utils';
import type { TraitRequirementRow } from '@/types';

/** Whose images a rule shows: an entity's, read from that entity; a location's, read from the played persona
 *  (Q48); or an item's, read from its Item Instance's owner. A Blueprint stat's gate reads the entity that holds it,
 *  and a Skill's Condition reads its user. */
export type RuleHost = { kind: 'entity'; id: string } | { kind: 'location' } | { kind: 'item'; id: string } | { kind: 'blueprint' } | { kind: 'skill' };

/** Every location's rule host, one object so a memo keyed on it holds. */
export const LOCATION_RULE_HOST: RuleHost = { kind: 'location' };

/** A world stat's rule host: it reads the played persona, as a location's does. */
export const PLAYER_RULE_HOST = LOCATION_RULE_HOST;

/** A Blueprint stat's rule host. */
export const BLUEPRINT_RULE_HOST: RuleHost = { kind: 'blueprint' };

/** Every Skill's rule host. */
export const SKILL_RULE_HOST: RuleHost = { kind: 'skill' };

/** An entity's rule host, the same object while the id holds. */
export const useEntityRuleHost = (id: string | undefined): RuleHost | undefined =>
  useMemo(() => (id ? { kind: 'entity', id } : undefined), [id]);

/** An item's rule host, the same object while the id holds. */
export const useItemRuleHost = (id: string): RuleHost => useMemo(() => ({ kind: 'item', id }), [id]);

const ITEM_CLAUSE_HOST: ClauseHost = { kind: 'item' };
const SKILL_CLAUSE_HOST: ClauseHost = { kind: 'skill' };
const PERSONA_CLAUSE_HOST: ClauseHost = { kind: 'persona' };
const BLUEPRINT_CLAUSE_HOST: ClauseHost = { kind: 'blueprint' };

/** The host a rule's Conditions sit on, as its clauses read them. */
const clauseHostOf = (input: GateInput, host: RuleHost): ClauseHost => {
  if (host.kind === 'entity') return { kind: 'entity', id: host.id, name: input.owners.find((o) => o.id === host.id)?.name };
  if (host.kind === 'blueprint') return BLUEPRINT_CLAUSE_HOST;
  if (host.kind === 'skill') return SKILL_CLAUSE_HOST;
  return host.kind === 'item' ? ITEM_CLAUSE_HOST : PERSONA_CLAUSE_HOST;
};

/** Each row of an image rule on `host` as its Conditions' clauses, in the Requires field's words. */
const hostRuleClauses = (input: GateInput, host: RuleHost, rows: readonly TraitRequirementRow[]): string[][] => {
  const clausesOf = conditionClauses(input, 'ui');
  const clauseHost = clauseHostOf(input, host);
  return rows.map((row) => row.all.map((req) => clauseText(clausesOf(req, { host: clauseHost }))));
};

/** `rows` on `host` as "A and B, or C", placeholders labeled; null with no rows or nothing to read targets from. */
export function useHostRuleText(host: RuleHost | undefined, rows: readonly TraitRequirementRow[]): string | null {
  const source = useRuleSource();
  return useMemo(() => {
    if (!source || !host || !rows.length) return null;
    return labelPlaceholders(ruleText(hostRuleClauses(source.gateInput, host, rows)), source.placeholders);
  }, [source, host, rows]);
}

/** A rule target has nowhere to open in the gallery. */
const noop = () => {};
const never = () => false;

/** Whether anything here can supply a rule's targets: the host's builder, a trait store, or the loaded world. */
export function useHasRuleSource(): boolean {
  const build = useContext(RuleSourceContext);
  const store = useContext(TraitStoreContext);
  const world = useGameDataOptional();
  return !!(build ?? store ?? world);
}

/** The ⓘ body beside an image's Visibility Rule. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const visibilityRuleInfo = (): string => i18n.t(($) => $.editor.imageRuleCog.visibilityRuleInfo);

/** The Requirement Rows editor over one rule of `host`, such as an image's, with the host as the default owner. */
export function HostRuleRows({ host, rows, onChange, label, info, labelAside, emptyLabel }: {
  host: RuleHost;
  rows: TraitRequirementRow[];
  onChange: (rows: TraitRequirementRow[]) => void;
  label?: string;
  /** The ⓘ body beside the label. */
  info?: string;
  /** Beside the label, such as a Link's Reset. */
  labelAside?: ReactNode;
  /** What no rows means. */
  emptyLabel?: string;
}) {
  const { t } = useTranslation('editor');
  const source = useRuleSource();
  const read = useMemo(() => {
    if (!source) return null;
    const clauseHost = clauseHostOf(source.gateInput, host);
    // No trait is the host, so nothing is left out of the targets.
    return {
      targets: requirementTargets(source.gateInput, clauseHost), options: requirementOptions(source.gateInput),
      clausesOf: conditionClauses(source.gateInput, 'ui'), clauseHost,
    };
  }, [source, host]);
  if (!source || !read) return null;
  return (
    <RequirementRowsField
      label={label ?? t(($) => $.editor.imageRuleCog.visibilityRule)}
      info={info}
      labelAside={labelAside}
      emptyLabel={emptyLabel}
      rows={rows}
      targets={read.targets}
      options={read.options}
      clausesOf={read.clausesOf}
      clauseHost={read.clauseHost}
      placeholders={source.placeholders}
      offWorld={source.offWorld}
      onChange={onChange}
      onOpen={noop}
      opens={never}
    />
  );
}

/** One image's rule editor, as the cog's popover and the Media tab's image panel show it. */
export function ImageRuleEditor(props: {
  host: RuleHost;
  rows: TraitRequirementRow[];
  onChange: (rows: TraitRequirementRow[]) => void;
}) {
  const { t } = useTranslation('editor');
  return (
    <HostRuleRows {...props} info={visibilityRuleInfo()} emptyLabel={t(($) => $.editor.imageRuleCog.alwaysShows)} />
  );
}

/** "Shown while …" under the framed thumbnail, read through the rule text helpers. It mounts only for an image
 *  that has a rule, so an entity with none never builds the gate input. */
export function ImageRuleSummary({ host, rows, className }: { host: RuleHost; rows: TraitRequirementRow[]; className?: string }) {
  const source = useRuleSource();
  const line = useMemo(
    () => source && shownWhileLine(hostRuleClauses(source.gateInput, host, rows)),
    [source, host, rows],
  );
  if (!source || !line) return null;
  const text = labelPlaceholders(line, source.placeholders);
  return <Hint data-image-rule-summary="" className={className} title={text}>{text}</Hint>;
}

/**
 * The framed picture's Visibility Rule, as an icon button over the frame's corner. Its tooltip and name carry the
 * rule's text, and its outline turns primary while a rule is set.
 */
export function ImageRuleButton({ host, rows, onChange, className }: {
  host: RuleHost;
  rows: TraitRequirementRow[];
  onChange: (rows: TraitRequirementRow[]) => void;
  className?: string;
}) {
  const { t } = useTranslation('editor');
  const text = useHostRuleText(host, rows);
  const tip = text
    ? t(($) => $.editor.imageRuleCog.tipShownWhile, { rule: text })
    : t(($) => $.editor.imageRuleCog.tipAlwaysShows);
  return (
    <Popover modal>
      <Tip tip={tip}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon"
            data-image-rule-button=""
            className={cn('bg-background/80 backdrop-blur', text && 'border-primary text-primary', className)}
          >
            <Eye className="h-4 w-4" aria-hidden />
          </Button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent align="end" className="w-[28rem] max-w-[calc(100vw-2rem)] space-y-2">
        <ScrollArea className="max-h-[min(24rem,60dvh)]">
          <ImageRuleEditor host={host} rows={rows} onChange={onChange} />
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The cog on a gallery thumbnail. It opens the rows editor in a modal popover, so the wheel scrolls it inside
 * the entity editor's dialog. The popover mounts its rows only while open, so the gate input is built then.
 * `className` places the cog; it shows on hover and focus, and stays while the popover is open.
 */
export function ImageRuleCog({ host, rows, onChange, className }: {
  host: RuleHost;
  rows: TraitRequirementRow[];
  onChange: (rows: TraitRequirementRow[]) => void;
  className?: string;
}) {
  const { t } = useTranslation('editor');
  return (
    <Popover modal>
      <Tip tip={t(($) => $.editor.imageRuleCog.visibilityRule)}>
        <PopoverTrigger asChild>
          <button
            type="button"
            data-image-rule-cog=""
            className={cn(
              'flex h-5 w-5 items-center justify-center rounded-full bg-overlay/70 text-white',
              'opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100',
              '[@media(hover:none)]:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              className,
            )}
          >
            <Settings className="h-3 w-3" aria-hidden />
          </button>
        </PopoverTrigger>
      </Tip>
      <PopoverContent align="start" className="w-[28rem] max-w-[calc(100vw-2rem)] space-y-2">
        <ScrollArea className="max-h-[min(24rem,60dvh)]">
          <ImageRuleEditor host={host} rows={rows} onChange={onChange} />
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
