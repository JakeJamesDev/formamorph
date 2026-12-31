import { useCallback, useEffect, useMemo, useRef, useReducer, useState, type ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAuthoredWorldStoreOptional, useDerivedWorldOptional, useGameDataActionsOptional } from '@/contexts/authoredWorldStore';
import { updateOwnedStat } from '@/lib/ownedStats';
import { updateOwnedTrait } from '@/lib/ownedTraits';
import { setTraitLinkScripts } from '@/lib/blueprints';
import { Checkbox } from '@/components/ui/checkbox';
import { Hint } from '@/components/ui/typography';
import { ScrollArea } from '@/components/ui/scroll-area';
import { openingRenameScope } from '@/lib/openingNameCode';
import { pickedEdits, planCodeRename, type CodeRenamePlan, type MediaRenameNoun, type PickBox, type RenamePick, type RenameRoot } from '@/lib/statCodeRename';
import { setStatLinkScripts, withStatLinks } from '@/lib/statLinks';
import { scriptsOf, withScriptCode } from '@/lib/scripts';
import { withToolCode } from '@/lib/tools/worldTools';
import type { Stat, StatLink, Trait, TraitLink } from '@/types';
import { CodeRenameContext, type CodeRenameRequest, type OfferCodeRename } from '@/lib/useCodeRename';

/**
 * The offer to carry a rename into stat code, and the dialog that asks it.
 *
 * A commit is blur or Enter on a name field, or a find-and-replace pass over one. Keystrokes are not
 * commits: the offer would otherwise fire on every letter of a name being typed. A plan is built from both
 * of a stat's code boxes as they are when the question is put, and applied through the editor's normal
 * write path, so Discard reverts the rename and the rewrite together.
 */

/** The noun a renamed thing goes by, for the question the dialog asks. */
type RenameNoun = 'stat' | 'placeholder' | 'trait' | 'location' | 'worldOption' | 'effect' | 'skill' | 'item' | 'currency' | 'body' | 'slot' | 'mediaEntry' | 'layer' | 'opening'
  | 'entity' | 'dictionary' | 'image' | 'sound' | 'layeredImage';

/** The noun each map's entries go by. */
const rootNouns: Record<RenameRoot, RenameNoun> = { stats: 'stat', placeholders: 'placeholder', traits: 'trait', locations: 'location', options: 'worldOption', effects: 'effect', skills: 'skill', items: 'item', currencies: 'currency', bodies: 'body', slots: 'slot', media: 'mediaEntry', layers: 'layer', openings: 'opening' };

/** The media noun a caller names, as one of the dialog's nouns. */
function mediaNoun(noun: MediaRenameNoun): RenameNoun {
  switch (noun) {
    case 'image': return 'image';
    case 'sound': return 'sound';
    case 'layeredImage': return 'layeredImage';
  }
}

/** What the dialog calls the thing that was renamed. An owner of placeholders is reached through the
 *  `placeholders` map but is an entity or a dictionary. "Placeholder" would name the wrong row. */
const renamedNoun = (plan: CodeRenamePlan): RenameNoun =>
  (plan.noun !== undefined ? mediaNoun(plan.noun)
    : plan.subject && plan.subject.kind !== 'placeholder' ? plan.subject.kind : rootNouns[plan.root]);

/** Whose code the plan rewrites: its stats, traits, world scripts, World Tools, items, Effects, then Skills, each counted where there are any. */
function codeOwnersText(t: TFunction<'editor'>, plan: CodeRenamePlan): string {
  const traits = plan.edits.filter(({ home }) => isTraitHome(home)).length;
  const stats = plan.edits.filter(({ home }) => isStatHome(home)).length;
  const world = plan.edits.find(({ home }) => home.kind === 'world');
  const scripts = world ? Object.keys(world.scripts).length : 0;
  const tools = plan.edits.filter(({ home }) => home.kind === 'tool').length;
  const items = plan.edits.filter(({ home }) => home.kind === 'item').length;
  const effects = plan.edits.filter(({ home }) => home.kind === 'effect').length;
  const skills = plan.edits.filter(({ home }) => home.kind === 'skill').length;
  const parts = [
    ...(stats ? [t(($) => $.editor.codeRenameOffer.owners.stats, { count: stats })] : []),
    ...(traits ? [t(($) => $.editor.codeRenameOffer.owners.traits, { count: traits })] : []),
    ...(scripts ? [t(($) => $.editor.codeRenameOffer.owners.worldScripts, { count: scripts })] : []),
    ...(tools ? [t(($) => $.editor.codeRenameOffer.owners.worldTools, { count: tools })] : []),
    ...(items ? [t(($) => $.editor.codeRenameOffer.owners.items, { count: items })] : []),
    ...(effects ? [t(($) => $.editor.codeRenameOffer.owners.effects, { count: effects })] : []),
    ...(skills ? [t(($) => $.editor.codeRenameOffer.owners.skills, { count: skills })] : []),
  ];
  return parts.length ? parts.reduce((first, second) => t(($) => $.editor.codeRenameOffer.owners.and, { first, second })) : '';
}

const isTraitHome = (home: CodeRenamePlan['edits'][number]['home']) =>
  home.kind === 'trait' || home.kind === 'entityTrait' || home.kind === 'traitLink';
const isStatHome = (home: CodeRenamePlan['edits'][number]['home']) =>
  home.kind === 'stat' || home.kind === 'entity' || home.kind === 'link';

/** The question the dialog asks: whose code names the old name, how often, and what it would become. */
function renameQuestion(t: TFunction<'editor'>, plan: CodeRenamePlan): string {
  const values = { owners: codeOwnersText(t, plan), oldName: plan.oldName, newName: plan.newName, count: plan.references };
  switch (renamedNoun(plan)) {
    case 'stat': return t(($) => $.editor.codeRenameOffer.question.stat, values);
    case 'placeholder': return t(($) => $.editor.codeRenameOffer.question.placeholder, values);
    case 'trait': return t(($) => $.editor.codeRenameOffer.question.trait, values);
    case 'location': return t(($) => $.editor.codeRenameOffer.question.location, values);
    case 'worldOption': return t(($) => $.editor.codeRenameOffer.question.worldOption, values);
    case 'effect': return t(($) => $.editor.codeRenameOffer.question.effect, values);
    case 'skill': return t(($) => $.editor.codeRenameOffer.question.skill, values);
    case 'item': return t(($) => $.editor.codeRenameOffer.question.item, values);
    case 'currency': return t(($) => $.editor.codeRenameOffer.question.currency, values);
    case 'body': return t(($) => $.editor.codeRenameOffer.question.body, values);
    case 'slot': return t(($) => $.editor.codeRenameOffer.question.slot, values);
    case 'mediaEntry': return t(($) => $.editor.codeRenameOffer.question.mediaEntry, values);
    case 'layer': return t(($) => $.editor.codeRenameOffer.question.layer, values);
    case 'opening': return t(($) => $.editor.codeRenameOffer.question.opening, values);
    case 'entity': return t(($) => $.editor.codeRenameOffer.question.entity, values);
    case 'dictionary': return t(($) => $.editor.codeRenameOffer.question.dictionary, values);
    case 'image': return t(($) => $.editor.codeRenameOffer.question.image, values);
    case 'sound': return t(($) => $.editor.codeRenameOffer.question.sound, values);
    case 'layeredImage': return t(($) => $.editor.codeRenameOffer.question.layeredImage, values);
  }
}

/** The Layer references the author picks, in script order. */
const unsureOf = (plan: CodeRenamePlan | null) =>
  (plan?.pickBoxes ?? []).flatMap((box) => box.unsure.map((reference) => ({ ...reference, box })));

/** Where a picked reference sits, as the editor names that code. */
function whereText(t: TFunction<'editor'>, { home, name, entity, scriptNumber }: PickBox, line: number): string {
  const trait = isTraitHome(home);
  const owner = home.kind === 'world'
    ? (scriptNumber ? t(($) => $.editor.codeRenameOffer.where.worldScriptNumbered, { number: scriptNumber }) : t(($) => $.editor.codeRenameOffer.where.worldScript))
    : home.kind === 'tool' ? t(($) => $.editor.codeRenameOffer.where.tool, { name })
      : home.kind === 'item'
        ? (scriptNumber ? t(($) => $.editor.codeRenameOffer.where.itemScript, { name, number: scriptNumber }) : t(($) => $.editor.codeRenameOffer.where.item, { name }))
        : home.kind === 'effect'
          ? (scriptNumber ? t(($) => $.editor.codeRenameOffer.where.effectScript, { name, number: scriptNumber }) : t(($) => $.editor.codeRenameOffer.where.effect, { name }))
          : home.kind === 'skill'
            ? (scriptNumber ? t(($) => $.editor.codeRenameOffer.where.skillScript, { name, number: scriptNumber }) : t(($) => $.editor.codeRenameOffer.where.skill, { name }))
            : entity !== undefined
              ? (trait ? t(($) => $.editor.codeRenameOffer.where.entityTrait, { entity, name }) : t(($) => $.editor.codeRenameOffer.where.entityStat, { entity, name }))
              : (trait ? t(($) => $.editor.codeRenameOffer.where.trait, { name }) : t(($) => $.editor.codeRenameOffer.where.stat, { name }));
  return t(($) => $.editor.codeRenameOffer.where.line, { owner, line });
}

/** Why a pick may name something else: another Layer, Opening or entry of the old name. */
function sharedNameText(t: TFunction<'editor'>, plan: CodeRenamePlan, oldName: string): string {
  const values = { oldName };
  if (plan.root === 'layers') return t(($) => $.editor.codeRenameOffer.sharedName.layer, values);
  if (plan.root === 'openings') return t(($) => $.editor.codeRenameOffer.sharedName.opening, values);
  return t(($) => $.editor.codeRenameOffer.sharedName.other, values);
}

/** The one value every entry has, or null where they differ. */
const shared = <T,>(values: readonly T[]): T | null => (values.every((value) => value === values[0]) ? values[0] : null);

/** Where a row's reference is, and the name it reads where that is not the renamed one. */
function rowText(t: TFunction<'editor'>, { box, line, renamed }: RenamePick & { box: PickBox }) {
  const where = whereText(t, box, line);
  return renamed ? t(($) => $.editor.codeRenameOffer.where.renamed, { where, oldName: renamed.oldName, newName: renamed.newName }) : where;
}

/** What the dialog says above the picks: after a sure count, or alone. It names a name only where every row has it. */
function unsureLead(t: TFunction<'editor'>, plan: CodeRenamePlan, picks: readonly RenamePick[]) {
  const count = picks.length;
  const oldName = shared(picks.map((pick) => pick.renamed?.oldName ?? plan.oldName));
  const newName = shared(picks.map((pick) => pick.renamed?.newName ?? plan.newName));
  const sharedName = oldName === null ? t(($) => $.editor.codeRenameOffer.sharedName.several) : sharedNameText(t, plan, oldName);
  if (plan.references) {
    return oldName === null ? t(($) => $.editor.codeRenameOffer.unsureAfterSureMixed, { sharedName, count })
      : t(($) => $.editor.codeRenameOffer.unsureAfterSure, { sharedName, count });
  }
  return newName === null ? t(($) => $.editor.codeRenameOffer.unsureAloneMixed, { sharedName, count })
    : t(($) => $.editor.codeRenameOffer.unsureAlone, { sharedName, newName, count });
}

/** Mount the offer and its dialog. Everything under it can ask through `useCodeRenameOffer`. */
export function CodeRenameProvider({ children }: { children: ReactNode }) {
  const store = useAuthoredWorldStoreOptional();
  const actions = useGameDataActionsOptional();
  // A rename follows the tree as code reads it, which these two name.
  const allPlaceholders = useDerivedWorldOptional('allPlaceholders');
  const placeholderOwners = useDerivedWorldOptional('placeholderOwners');
  // A queue, because one Replace All can rename several things at once. Requests are held rather than
  // plans: each answer rewrites code the next request has to read, so a plan is built only once its
  // request reaches the front.
  const [queue, setQueue] = useState<CodeRenameRequest[]>([]);
  // Followed only while a question is open, so it stays correct and an edit otherwise costs nothing.
  const asking = queue.length > 0;
  const [revision, followWorld] = useReducer((count: number) => count + 1, 0);
  useEffect(() => (asking && store ? store.subscribe(followWorld) : undefined), [asking, store]);

  const pending = useMemo(() => {
    if (!queue.length) return null;
    const world = store?.getSnapshot();
    const stats = world?.stats ?? [], statGroups = world?.statGroups ?? [];
    const traits = world?.traits ?? [], traitGroups = world?.traitGroups ?? [];
    const entities = world?.entities ?? [], locations = world?.locations ?? [];
    const placeholders = { list: allPlaceholders ?? [], owners: placeholderOwners };
    // What a Layer rename reads to tell which Layered Image a script resolves to.
    const layered = { mediaList: world?.worldOverview?.mediaList };
    for (let i = 0; i < queue.length; i += 1) {
      const { openingOwner, ...request } = queue[i];
      const opening = request.root === 'openings' && openingOwner
        ? openingRenameScope({ worldOpenings: world?.worldOverview?.openings, entities, locations }, openingOwner, request.oldName, placeholders.list)
        : null;
      const plan = planCodeRename({
        ...request, stats, statGroups, traits, traitGroups, entities, placeholders,
        dictionaries: world?.dictionaries ?? [], worldScripts: world?.scripts ?? [], worldTools: world?.tools ?? [],
        items: world?.items ?? [], effects: world?.effects ?? [], effectGroups: world?.effectGroups,
        skills: world?.skills ?? [], skillGroups: world?.skillGroups,
        locations, currencies: world?.currencies ?? [], worldOptions: world?.options ?? [],
        bodies: world?.bodies ?? [], slots: world?.slots ?? [],
        ...(request.root === 'layers' ? layered : {}),
        ...(opening && { opening }),
      });
      if (plan) return { plan, through: i };
    }
    return null;
  }, [queue, store, revision, allPlaceholders, placeholderOwners]);
  const plan: CodeRenamePlan | null = pending?.plan ?? null;
  // What the dialog reads, kept past the answer: the plan goes as soon as the question is settled, and the
  // body would otherwise empty while the dialog is still animating out.
  const shown = useRef<CodeRenamePlan | null>(null);
  if (plan) shown.current = plan;

  // Requests nothing references ask nothing, so they are dropped rather than left to be rescanned.
  useEffect(() => {
    if (!pending && queue.length) setQueue([]);
  }, [pending, queue.length]);

  const offer = useCallback<OfferCodeRename>((request) => {
    setQueue((waiting) => [...waiting, request]);
  }, []);

  /**
   * Drop the question just answered, and anything ahead of it nothing references.
   *
   * Keyed on the request itself rather than on its index, because answering arrives twice: Update Code runs
   * its own handler and then closes the dialog, which reports the close as well. Finding the request gone
   * makes the second call do nothing, where a second slice would swallow the next question whole.
   */
  const answered = pending ? queue[pending.through] : null;
  const settle = () => {
    if (!answered) return;
    setQueue((waiting) => {
      const at = waiting.indexOf(answered);
      return at < 0 ? waiting : waiting.slice(at + 1);
    });
  };

  const apply = (picked: ReadonlySet<string>) => {
    if (!plan) return;
    const edits = plan.pickBoxes ? pickedEdits(plan.pickBoxes, picked).edits : plan.edits;
    const world = store?.getSnapshot();
    const worldStats = world?.stats ?? [], worldTraits = world?.traits ?? [];
    const ownScripts = world?.scripts ?? [], ownTools = world?.tools ?? [];
    const worldItems = world?.items ?? [], worldEffects = world?.effects ?? [], worldSkills = world?.skills ?? [];
    const {
      updateStat: write, updateTrait: writeTrait, updateItem: writeItem, updateEffect: writeEffect, updateSkill: writeSkill,
      editEntity: edit, setWorldScripts: writeWorldScripts, setWorldTools: writeWorldTools,
    } = actions ?? {};
    const byId = new Map(worldStats.map((stat) => [stat.id, stat]));
    const traitById = new Map(worldTraits.map((trait) => [trait.id, trait]));
    // The Blueprint scripts this rename rewrites, so a link's snapshot of them moves with them.
    const blueprintAfter = new Map(edits.flatMap(({ home, scripts }) => (home.kind === 'stat' ? [[home.statId, scripts]] : [])));
    const traitAfter = new Map(edits.flatMap(({ home, scripts }) => (home.kind === 'trait' ? [[home.traitId, scripts]] : [])));
    // Only the scripts the plan rewrote, so a script the rename never read keeps whatever it holds.
    const rewritten = <T extends Stat | Trait>(item: T, scripts: Record<string, string>): T => ({ ...item, scripts: withScriptCode(scriptsOf(item), scripts) });
    // Each Tool is its own edit of one list, so they are written together.
    const toolCode = Object.assign({}, ...edits.filter(({ home }) => home.kind === 'tool').map(({ scripts }) => scripts));
    if (Object.keys(toolCode).length) writeWorldTools?.(withToolCode(ownTools, toolCode));
    for (const { home, scripts } of edits) {
      if (home.kind === 'tool') continue;
      if (home.kind === 'world') {
        writeWorldScripts?.(withScriptCode(ownScripts, scripts));
      } else if (home.kind === 'item') {
        const item = worldItems.find((entry) => entry.id === home.itemId);
        if (item && writeItem) writeItem({ ...item, scripts: withScriptCode(item.scripts ?? [], scripts) });
      } else if (home.kind === 'effect') {
        const effect = worldEffects.find((entry) => entry.id === home.effectId);
        if (effect && writeEffect) writeEffect({ ...effect, scripts: withScriptCode(effect.scripts ?? [], scripts) });
      } else if (home.kind === 'skill') {
        const skill = worldSkills.find((entry) => entry.id === home.skillId);
        if (skill && writeSkill) writeSkill({ ...skill, scripts: withScriptCode(skill.scripts ?? [], scripts) });
      } else if (home.kind === 'trait') {
        const trait = traitById.get(home.traitId);
        if (trait && writeTrait) writeTrait(rewritten(trait, scripts));
      } else if (home.kind === 'entityTrait') {
        edit?.(home.entityId, (entity) => {
          const trait = entity.traits?.find((entry) => entry.id === home.traitId);
          return trait ? updateOwnedTrait(entity, rewritten(trait, scripts)) : entity;
        });
      } else if (home.kind === 'traitLink') {
        const original = traitById.get(home.traitId);
        if (!original) continue;
        const rewrite = (link: TraitLink) => {
          const overridden = link.overrides?.[home.traitId]?.scripts?.value ?? [];
          const before = scriptsOf(original);
          const after = withScriptCode(before, traitAfter.get(home.traitId) ?? {});
          return setTraitLinkScripts(link, home.traitId, withScriptCode(overridden, scripts), before, after);
        };
        edit?.(home.entityId, (entity) => ({
          ...entity, traitLinks: (entity.traitLinks ?? []).map((link) => (link.id === home.linkId ? rewrite(link) : link)),
        }));
      } else if (home.kind === 'stat') {
        const stat = byId.get(home.statId);
        if (stat && write) write(rewritten(stat, scripts));
      } else if (home.kind === 'entity') {
        edit?.(home.entityId, (entity) => {
          const stat = entity.stats?.find((entry) => entry.id === home.statId);
          return stat ? updateOwnedStat(entity, rewritten(stat, scripts)) : entity;
        });
      } else {
        const original = byId.get(home.statId);
        if (!original) continue;
        const rewrite = (link: StatLink) => {
          const overridden = link.overrides?.[home.statId]?.scripts?.value ?? [];
          const before = scriptsOf(original);
          const after = withScriptCode(before, blueprintAfter.get(home.statId) ?? {});
          return setStatLinkScripts(link, home.statId, withScriptCode(overridden, scripts), before, after);
        };
        edit?.(home.entityId, (entity) =>
          withStatLinks(entity, (entity.statLinks ?? []).map((link) => (link.id === home.linkId ? rewrite(link) : link))));
      }
    }
    settle();
  };

  return (
    <CodeRenameContext.Provider value={offer}>
      {children}
      <CodeRenameDialog plan={shown.current} open={plan !== null} onApply={apply} onSettle={settle} />
    </CodeRenameContext.Provider>
  );
}

/** The question itself. `plan` is what the body reads, kept while the dialog animates out. */
export function CodeRenameDialog({ plan, open, onApply, onSettle }: {
  plan: CodeRenamePlan | null;
  open: boolean;
  /** Takes the ids of the picked Layer references. */
  onApply: (picked: ReadonlySet<string>) => void;
  onSettle: () => void;
}) {
  const { t } = useTranslation('editor');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [seen, setSeen] = useState(plan);
  if (seen !== plan) { setSeen(plan); setPicked(new Set()); }
  const unsure = unsureOf(plan);
  const pick = (id: string, on: boolean) => setPicked((was) => {
    const next = new Set(was);
    if (on) next.add(id); else next.delete(id);
    return next;
  });
  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!next) onSettle(); }}>
      <AlertDialogContent surface="codeRename">
        <AlertDialogHeader>
          <AlertDialogTitle>{t(($) => $.editor.codeRenameOffer.title)}</AlertDialogTitle>
          <AlertDialogDescription>
            {plan && (plan.references > 0 || !unsure.length) && renameQuestion(t, plan)}
            {plan && unsure.length > 0 && <>{plan.references > 0 && ' '}{unsureLead(t, plan, unsure)}</>}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {unsure.length > 0 && (
          <ScrollArea className="max-h-64">
            <ul className="flex flex-col gap-2" aria-label={t(($) => $.editor.codeRenameOffer.referencesToPick)}>
              {unsure.map((reference) => (
                <li key={reference.id}>
                  <label className="flex items-start gap-2 text-label">
                    <span className="flex h-[1lh] shrink-0 items-center">
                      <Checkbox checked={picked.has(reference.id)} onCheckedChange={(checked) => pick(reference.id, checked === true)} />
                    </span>
                    <span className="min-w-0">
                      <code className="block truncate font-mono">{reference.text}</code>
                      <Hint as="span">{rowText(t, reference)}</Hint>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{t(($) => $.editor.codeRenameOffer.leaveCode)}</AlertDialogCancel>
          <AlertDialogAction onClick={() => onApply(picked)}>{t(($) => $.editor.codeRenameOffer.updateCode)}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
