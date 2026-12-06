import type { ReactNode } from 'react';
import { Trans } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { BlueprintFooter, EditBlueprintButton } from '@/components/editor/BlueprintReset';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { updateOwnedStat } from '@/lib/ownedStats';
import { labelPlaceholders } from '@/lib/placementLetters';
import {
  detachStatLink, editStatLink, resetStatLinkFieldOn, resetStatLinkOn, resetStatLinkStatOn, statLinkState,
  type EntityStatRows, type StatLinkWorld,
} from '@/lib/statLinks';
import { ancestors, parentLookup } from '@/lib/ancestors';
import { offWorldOf } from '@/lib/scriptBoxHome';
import type { Entity, Placeholder, Stat, StatGroup } from '@/types';
import type { StatPanelTab } from '@/views/statPanelTabs';
import StatManager, { type StatEditorStore } from './StatManager';
import { LinkNotice } from './TraitLinkPanel';

/** The world groups from the top down to the stat or group, the item last. */
function originalPath(groups: readonly StatGroup[], item: { name: string; parentId?: string | null; groupId?: string | null }): string[] {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const start = item.groupId ?? item.parentId;
  const above = start ? [start, ...ancestors(start, parentLookup(groups, (g) => g.parentId))] : [];
  return [...above.reverse().flatMap((id) => byId.get(id)?.name ?? []), item.name];
}

/** A link panel's notice line, naming the original in `name`. */
function linkLine(line: 'missing' | 'standalone' | 'from' | 'partOf', name: ReactNode): ReactNode {
  const t = i18n.getFixedT(null, 'editor');
  const components = { name: <>{name}</> };
  switch (line) {
    case 'missing': return <Trans t={t} i18nKey={($) => $.editor.entityStatPanels.linkedToMissing} components={components} />;
    case 'standalone': return <Trans t={t} i18nKey={($) => $.editor.entityStatPanels.linkedToStandalone} components={components} />;
    case 'from': return <Trans t={t} i18nKey={($) => $.editor.entityStatPanels.linkedFrom} components={components} />;
    case 'partOf': return <Trans t={t} i18nKey={($) => $.editor.entityStatPanels.partOfLinked} components={components} />;
  }
}

/** What one entity's stat panels read and write. */
export interface EntityStatPanelsInput {
  entity: Entity;
  /** The stats and groups the entity's links read their Blueprints from. */
  world: StatLinkWorld;
  edit: (change: (e: Entity) => Entity) => void;
  /** The entity's Stats tab rows, ids as `entityStatRows` gives them. */
  rows: EntityStatRows;
  /** The stats the entity holds in play, which a stat's code and sliders read beside it. */
  resolved: Stat[];
  placeholders: Placeholder[];
  /** No world holds the entity, so an unbound link has nowhere to look its Blueprint up. */
  standalone?: boolean;
  tab: StatPanelTab;
  onTabChange: (tab: StatPanelTab) => void;
}

/** One entity's stat panels: the store its own stats edit through, a link row's panel and footer, and Detach.
 *  Ids are the entity's own row ids. */
export function entityStatPanels({ entity, world, edit, rows, resolved, placeholders, standalone = false, tab, onTabChange }: EntityStatPanelsInput): {
  store: StatEditorStore;
  linkDetail: (id: string, key?: string) => ReactNode;
  /** `onEditBlueprint` selects the original, where the host can. */
  linkFooter: (id: string, onEditBlueprint?: (originalId: string) => void) => ReactNode;
  /** The id the detached item takes, or null when the link or its original is gone. */
  detach: (linkId: string) => string | null;
} {
  const morphOwner = { name: labelPlaceholders(entity.name, placeholders), model: entity.model, vrmPick: entity.vrmPick };
  const offWorld = offWorldOf(entity, world);
  const store: StatEditorStore = {
    stats: resolved, updateStat: (stat) => edit((e) => updateOwnedStat(e, stat)), ownerId: entity.id, morphOwner, offWorld,
  };
  const pathOf = (originalId: string) => {
    const item = world.stats.find((s) => s.id === originalId) ?? world.statGroups.find((g) => g.id === originalId);
    return item ? originalPath(world.statGroups, item).join(' › ') : '';
  };

  const linkDetail = (id: string, key = id) => {
    const row = rows.linked.get(id)!;
    const { link, originalId } = row;
    const linkName = <strong><PlaceholderText text={row.unbound ? link.originalName : pathOf(link.originalId)} placeholders={placeholders} /></strong>;
    if (row.unbound) {
      return (
        <LinkNotice>
          {linkLine(standalone ? 'standalone' : 'missing', linkName)}
        </LinkNotice>
      );
    }
    const header = row.root
      ? <LinkNotice>{linkLine('from', linkName)}</LinkNotice>
      : <LinkNotice>{linkLine('partOf', linkName)}</LinkNotice>;
    const original = row.kind === 'stat' ? world.stats.find((s) => s.id === originalId) : undefined;
    if (!original) return header;
    const { overridden, stale } = statLinkState(original, link);
    return (
      <StatManager
        key={key}
        stat={rows.stats.find((s) => s.id === id)!}
        tab={tab}
        onTabChange={onTabChange}
        store={{ ...store, updateStat: (next) => edit((e) => editStatLink(world, e, link.id, originalId, next)) }}
        link={{
          linkId: link.id,
          originalId,
          overridden,
          stale,
          reset: (field) => edit((e) => resetStatLinkFieldOn(e, link.id, originalId, field)),
          header,
        }}
      />
    );
  };
  // Reset to Blueprint clears one linked stat, or on a group link's row, the whole link.
  const linkFooter = (id: string, onEditBlueprint?: (originalId: string) => void) => {
    const { link, originalId, kind, root, unbound } = rows.linked.get(id)!;
    if (unbound) return null;
    const editBlueprint = onEditBlueprint && <EditBlueprintButton onClick={() => onEditBlueprint(originalId)} />;
    if (kind === 'stat') {
      return <BlueprintFooter canReset={!!link.overrides?.[originalId]} onReset={() => edit((e) => resetStatLinkStatOn(e, link.id, originalId))}>{editBlueprint}</BlueprintFooter>;
    }
    return root
      ? <BlueprintFooter canReset={!!link.overrides} onReset={() => edit((e) => resetStatLinkOn(e, link.id))}>{editBlueprint}</BlueprintFooter>
      : editBlueprint || null;
  };
  const detach = (linkId: string) => {
    const res = detachStatLink(world, entity, linkId);
    if (!res) return null;
    edit(() => res.entity);
    return res.newId;
  };
  return { store, linkDetail, linkFooter, detach };
}
