import { Fragment, useId, useState, type ReactElement, type ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Tip } from '@/components/ui/tooltip';
import {
  BreadcrumbPicker, type BreadcrumbPickerNode, type BreadcrumbPickerSection,
} from '@/components/ui/breadcrumb-picker';
import { MUTED_SENTENCE_TOKEN_CLASS } from '@/components/ui/sentence-token';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { ConditionClause, type ClauseContext } from '@/components/editor/ConditionClause';
import { labelPlaceholders } from '@/lib/placementLetters';
import {
  clauseText, conditionOwnerKey, conditionOwnerOf, sameCondition,
  type ClauseHost, type ClausePart, type ClauseView, type ConditionOption, type ConditionOptions,
} from '@/lib/traitGates';
import { joinAnd } from '@/lib/requirementSummary';
import type { PagedKind, ConditionPage, ConditionTargets } from '@/lib/conditionTargets';
import type { Placeholder, Condition, Requirement } from '@/types';
import { HintInfo } from '@/components/SettingsRows';

/** The add menu's categories over the owner pages. */
const pagedCategories: readonly { key: 'traits' | 'groups' | 'stats'; kind: PagedKind }[] = [
  { key: 'traits', kind: 'trait' },
  { key: 'groups', kind: 'group' },
  { key: 'stats', kind: 'stat' },
];

type PagedKey = (typeof pagedCategories)[number]['key'];

/** A paged category's heading. */
function pagedHeading(t: TFunction<'editor'>, key: PagedKey): string {
  switch (key) {
    case 'traits': return t(($) => $.editor.requirementRowsField.categories.traits);
    case 'groups': return t(($) => $.editor.requirementRowsField.categories.groups);
    case 'stats': return t(($) => $.editor.requirementRowsField.categories.stats);
  }
}

/** A page's section heading in a paged category, after the page's name. */
function pagedSection(t: TFunction<'editor'>, key: PagedKey, page: string): string {
  switch (key) {
    case 'traits': return t(($) => $.editor.requirementRowsField.pageSection.traits, { page });
    case 'groups': return t(($) => $.editor.requirementRowsField.pageSection.groups, { page });
    case 'stats': return t(($) => $.editor.requirementRowsField.pageSection.stats, { page });
  }
}

/** The picker's one time row: a time Condition starts with no daypart, unresolved until one is on. */
const timeOption = (label: string): ConditionOption => ({ condition: { kind: 'time', dayparts: [] }, label, breadcrumb: [] });

/** Where the open picker adds: a Requirement's index for **And**, or `new` for a Requirement of its own. */
type AddTarget = number | 'new';

const itemStatuses: readonly ('owned' | 'equipped')[] = ['owned', 'equipped'];

/**
 * The Requires field over plain data: each Requirement is one sentence of Conditions joined by "and", the
 * Requirements joined by "or" lines. Each Condition is one box of tokens with its × and its "and", so a box that does
 * not fit moves to the next line whole (Q22). "and…" adds a Condition to its Requirement, "or…" adds a Requirement, and
 * removing a Requirement's last Condition removes the Requirement. A new Condition starts with no owner (Q7).
 *
 * An edit never repeats another Condition in its Requirement, nor turns a one-Condition Requirement into a copy of another; a
 * list row or a flip that would is disabled. The same stat can sit in a Requirement twice, once as a floor and once as
 * a ceiling. A Requirement holds one time, one weather and one Opening Condition at most.
 *
 * The host supplies what the Requirements read: `targets` the traits, groups and stats by page with their owners,
 * `options` the other targets, `clausesOf` a Condition's clause parts and `clauseHost` the record a Condition
 * with no owner reads.
 */
export function RequirementsField({
  requirements, targets, options, clausesOf, clauseHost, placeholders, offWorld = false, onChange, onOpen, opens = () => true, label, info, labelAside, emptyLabel,
}: {
  requirements: Requirement[];
  targets: ConditionTargets;
  options: ConditionOptions;
  clausesOf: (condition: Condition, view?: ClauseView) => ClausePart[];
  clauseHost: ClauseHost;
  placeholders: readonly Placeholder[];
  offWorld?: boolean;
  onChange: (requirements: Requirement[]) => void;
  onOpen: (condition: Condition) => void;
  opens?: (condition: Condition) => boolean;
  /** The field's name, for a host whose Requirements are not a trait's. */
  label?: string;
  /** The ⓘ body beside the label. */
  info?: string;
  labelAside?: ReactNode;
  /** What no Requirements means, beside the add control while the list is empty. */
  emptyLabel?: string;
}) {
  const { t } = useTranslation('editor');
  const fieldLabel = label ?? t(($) => $.editor.requirementRowsField.requires);
  const [target, setTarget] = useState<AddTarget | null>(null);
  const labelId = useId();
  const emptyId = useId();
  const empty = requirements.length ? undefined : emptyLabel;

  // **And** never repeats a Condition in its Requirement; a new Requirement never repeats a one-Condition Requirement.
  const taken = target === null ? []
    : target === 'new' ? requirements.filter((r) => r.all.length === 1).map((r) => r.all[0])
    : requirements[target]?.all ?? [];
  const listed = (condition: Condition) => taken.some((r) => sameCondition(r, condition));
  const add = (condition: Condition) => {
    onChange(typeof target === 'number'
      ? requirements.map((requirement, i) => (i === target ? { all: [...requirement.all, condition] } : requirement))
      : [...requirements, { all: [condition] }]);
    setTarget(null);
  };
  const removeCondition = (requirementIndex: number, index: number) => onChange(requirements.flatMap((requirement, i) => {
    if (i !== requirementIndex) return [requirement];
    const all = requirement.all.filter((_, j) => j !== index);
    return all.length ? [{ all }] : [];
  }));
  // A replacement never repeats another Condition in its Requirement, nor turns a one-Condition Requirement into a copy of another.
  const canReplace = (requirementIndex: number, index: number, next: Condition) => {
    const requirement = requirements[requirementIndex];
    if (requirement.all.some((other, j) => j !== index && sameCondition(other, next))) return false;
    return requirement.all.length > 1 || !requirements.some((r, k) => k !== requirementIndex && r.all.length === 1 && sameCondition(r.all[0], next));
  };
  const replaceCondition = (requirementIndex: number, index: number, next: Condition) => onChange(requirements.map((requirement, i) =>
    (i === requirementIndex ? { all: requirement.all.map((condition, j) => (j === index ? next : condition)) } : requirement)));
  // A pick adds at once, with the owner of its page.
  const pick = (option: ConditionOption) => add(option.condition);
  /** Every way the row could be added is already listed, so the row has nothing left to add. */
  const exhausted = (option: ConditionOption) => {
    // One time Condition per Requirement: its chip edits the dayparts.
    if (option.condition.kind === 'time') return taken.some((r) => r.kind === 'time');
    if (option.condition.kind === 'weather') return taken.some((r) => r.kind === 'weather');
    if (option.condition.kind === 'opening') return taken.some((r) => r.kind === 'opening');
    return listed(option.condition);
  };

  const renderText = (text: string) => <PlaceholderText text={text} placeholders={placeholders} />;
  const plainText = (text: string) => labelPlaceholders(text, placeholders);
  const section = (heading: string, list: readonly ConditionOption[], tag = ''): BreadcrumbPickerSection<ConditionOption> => ({
    heading,
    rows: list.map((option) => ({
      // One target can sit on several pages.
      key: `${tag}${option.condition.kind}:${'id' in option.condition ? option.condition.id : ''}${option.condition.kind === 'item' ? `:${option.condition.status}` : ''}`,
      value: option,
      name: option.label,
      breadcrumb: option.breadcrumb,
      disabled: exhausted(option),
    })),
  });
  /** A page's rows of one kind. Off-world a stat reads the host's own page alone; a trait or group still reads
   *  the world the entity was opened from, once each and with no owner, and never the persona. */
  const rowsOf = (kind: PagedKind) => {
    const seen = new Set<string>();
    return (p: ConditionPage): ConditionOption[] => {
      const list = p.options.filter((o) => o.condition.kind === kind);
      if (!offWorld) return list;
      if (kind === 'stat') return p.own ? list : [];
      if (p.owner?.kind === 'you') return [];
      return list.flatMap((o): ConditionOption[] => {
        const id = 'id' in o.condition ? o.condition.id ?? '' : '';
        if (seen.has(id)) return [];
        seen.add(id);
        return [{ ...o, condition: { kind, id } }];
      });
    };
  };
  const shownItems = offWorld ? [] : options.items ?? [];
  const worldOptions = options.worldOptions ?? [];
  const category = (key: PagedKey | 'items' | 'time' | 'weather' | 'opening' | 'worldOptions' | 'playingAs', heading: string, children: BreadcrumbPickerNode<ConditionOption>[]): BreadcrumbPickerNode<ConditionOption>[] =>
    (children.length ? [{ kind: 'page', key, heading, children }] : []);
  const paged = pagedCategories.flatMap(({ key, kind }) => category(key, pagedHeading(t, key), targets.pages.map(rowsOf(kind)).flatMap((list, i): BreadcrumbPickerNode<ConditionOption>[] => {
    const p = targets.pages[i];
    return list.length ? [{ kind: 'page', key: `${key}:${p.key}`, heading: p.heading, children: [{ kind: 'section', ...section(pagedSection(t, key, p.sectionName), list, `${p.key}:`) }] }] : [];
  })));
  const hasStats = targets.pages.map(rowsOf('stat')).some((list) => list.length > 0);
  const searchable = joinAnd([
    t(($) => $.editor.requirementRowsField.searchWords.traits), t(($) => $.editor.requirementRowsField.searchWords.groups),
    ...(hasStats ? [t(($) => $.editor.requirementRowsField.searchWords.stats)] : []),
    ...(shownItems.length ? [t(($) => $.editor.requirementRowsField.searchWords.items)] : []),
    t(($) => $.editor.requirementRowsField.searchWords.timeOfDay),
    ...(options.weather ? [t(($) => $.editor.requirementRowsField.searchWords.weather)] : []),
    ...(options.opening ? [t(($) => $.editor.requirementRowsField.searchWords.openings)] : []),
    ...(worldOptions.length ? [t(($) => $.editor.requirementRowsField.searchWords.worldOptions)] : []),
    ...(offWorld ? [] : [t(($) => $.editor.requirementRowsField.searchWords.personas)]),
  ]);
  const timeOfDay = t(($) => $.editor.requirementRowsField.categories.timeOfDay);
  const weather = t(($) => $.editor.requirementRowsField.categories.weather);
  const opening = t(($) => $.editor.requirementRowsField.categories.opening);
  const worldOptionsHeading = t(($) => $.editor.requirementRowsField.categories.worldOptions);
  const playingAs = t(($) => $.editor.requirementRowsField.categories.playingAs);
  const tree: BreadcrumbPickerNode<ConditionOption>[] = [
    ...paged,
    ...category('items', t(($) => $.editor.requirementRowsField.categories.items), itemStatuses.flatMap((status) => {
      const list = shownItems.filter((o) => o.condition.kind === 'item' && o.condition.status === status);
      const heading = status === 'owned' ? t(($) => $.editor.requirementRowsField.itemSections.owned) : t(($) => $.editor.requirementRowsField.itemSections.equipped);
      return list.length ? [{ kind: 'section' as const, ...section(heading, list) }] : [];
    })),
    ...category('time', timeOfDay, [{ kind: 'section', ...section(timeOfDay, [timeOption(timeOfDay)]) }]),
    ...(options.weather ? category('weather', weather, [{ kind: 'section', ...section(weather, options.weather) }]) : []),
    ...(options.opening ? category('opening', opening, [{ kind: 'section', ...section(opening, options.opening) }]) : []),
    ...(worldOptions.length ? category('worldOptions', worldOptionsHeading, [{ kind: 'section', ...section(worldOptionsHeading, worldOptions) }]) : []),
    ...(offWorld ? [] : category('playingAs', playingAs, [{ kind: 'section', ...section(playingAs, options.personas) }])),
  ];

  const picker = (key: AddTarget, trigger: ReactElement) => (
    <BreadcrumbPicker
      tree={tree}
      onPick={pick}
      open={target === key}
      onOpenChange={(next) => setTarget(next ? key : null)}
      closeOnPick={false}
      searchPlaceholder={t(($) => $.editor.requirementRowsField.searchPlaceholder, { targets: searchable })}
      renderText={renderText}
      plainText={plainText}
      trigger={trigger}
    />
  );

  const ctx: ClauseContext = { options, targets, placeholders, offWorld, clausesOf, host: clauseHost, onOpen, opens };
  const textOf = (condition: Condition) => plainText(clauseText(clausesOf(condition, { host: clauseHost })));

  return (
    <div className="space-y-2" role="group" aria-labelledby={labelId}>
      <div className="flex items-center gap-2"><Label id={labelId}>{fieldLabel}</Label>{info && <HintInfo field={fieldLabel}>{info}</HintInfo>}{labelAside}</div>
      {requirements.length > 0 && (
        <ul className="space-y-0.5">
          {requirements.map((requirement, i) => {
            const requirementText = requirement.all.map(textOf).reduce((first, next, k) => (k ? t(($) => $.editor.requirementRowsField.conditionAnd, { first, next }) : next), '');
            return (
              // Requirements have no ids; an index key remounts nothing that holds state.
              <li key={i}>
                {i > 0 && <div className="pl-1 text-label leading-7 text-muted-foreground">{t(($) => $.editor.requirementRowsField.or)}</div>}
                <div data-requirement="" className="flex items-start gap-1 rounded px-1 py-0.5 text-label leading-7 hover:bg-muted/40">
                  <p className="min-w-0 flex-1">
                    {requirement.all.map((condition, j) => (
                      // One box per Condition: a box that does not fit moves to the next line whole, its "and" with it.
                      <Fragment key={`${condition.kind}:${'id' in condition ? condition.id : ''}:${conditionOwnerKey(conditionOwnerOf(condition))}:${j}`}>
                      {j > 0 && ' '}
                      <span data-clause="" className="inline-block max-w-full align-top">
                        <ConditionClause
                          condition={condition} ctx={ctx} first={j === 0}
                          edit={{ replace: (next) => replaceCondition(i, j, next), accepts: (next) => canReplace(i, j, next) }}
                        />
                        <button
                          type="button" aria-label={t(($) => $.editor.requirementRowsField.removeCondition, { condition: textOf(condition) })}
                          className="ml-0.5 inline-flex rounded-full p-0.5 align-middle text-muted-foreground hover:bg-muted hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                          onClick={() => removeCondition(i, j)}
                        >
                          <X className="h-3 w-3" aria-hidden />
                        </button>
                        {j < requirement.all.length - 1 ? <>{' '}{t(($) => $.editor.requirementRowsField.and)}</> : (
                          <>{' '}{picker(i, <button type="button" aria-label={t(($) => $.editor.requirementRowsField.addCondition)} className={MUTED_SENTENCE_TOKEN_CLASS}>{t(($) => $.editor.requirementRowsField.andMore)}</button>)}</>
                        )}
                      </span>
                      </Fragment>
                    ))}
                  </p>
                  <Tip tip={t(($) => $.editor.requirementRowsField.deleteRequirement)}>
                    <Button
                      type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                      aria-label={t(($) => $.editor.requirementRowsField.deleteRequirementNamed, { requirement: requirementText })} onClick={() => onChange(requirements.filter((_, k) => k !== i))}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </Tip>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="pl-1 text-label leading-7">
        {picker('new', (
          <button
            type="button" aria-label={requirements.length ? t(($) => $.editor.requirementRowsField.addAnotherWay) : undefined}
            aria-describedby={empty ? emptyId : undefined} className={MUTED_SENTENCE_TOKEN_CLASS}
          >
            {requirements.length ? t(($) => $.editor.requirementRowsField.orMore) : t(($) => $.editor.requirementRowsField.addRequirement)}
          </button>
        ))}
        {empty && <span id={emptyId} data-requirements-empty="" className="ml-2 text-muted-foreground">{empty}</span>}
      </div>
    </div>
  );
}
