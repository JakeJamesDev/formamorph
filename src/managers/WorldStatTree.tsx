import { useMemo, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { TreeCollapse } from '@/components/treeCollapse';
import { DropRefusalNotice } from '@/components/editor/DropRefusalNotice';
import { joinedList } from '@/components/editor/joinedList';
import { TREE_INDENT } from '@/components/EditorRow';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { useAuthoredWorld, useDerivedWorld, useReadWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { useEditorMode } from '@/lib/editorMode';
import { heldReasonText } from '@/lib/heldReasons';
import { duplicateOwnedStatNode, removeOwnedStat } from '@/lib/ownedStats';
import {
  applyOwnedStatDrop, getOwnedStatDropProjection, ownedStatRowId, ownedStatRows, type FlatStatRow, type OwnedStatTree,
  type StatDropRefusal,
} from '@/lib/ownedStatTree';
import { detachStatLink, removeEntityStatGroup, removeStatLink } from '@/lib/statLinks';
import type { StatReader } from '@/lib/statMoveReaders';
import type { Placeholder } from '@/types';
import { SortableTree, type SortableTreeAdapter } from './SortableTree';
import { useOwnedStatDelete } from './useOwnedStatDelete';
import { statRowSpec, type StatRowActions } from './statRowSpec';
import { chipInput } from './chipInput';
import { entityOwnerRow } from './entityOwnerRow';

/** The name a refusal blames: a trait, a stat, or what has the script. */
const readerName = (reader: Exclude<StatReader, { kind: 'readByWorld' }>): string => {
  switch (reader.kind) {
    case 'readByItem': return reader.item;
    case 'readByEffect': return reader.effect;
    case 'readBySkill': return reader.skill;
    case 'readByTool': return reader.tool;
    case 'readBy': case 'reads': return reader.stat;
    case 'change': case 'requires': case 'readByTrait': return reader.trait;
  }
};

/** The line after a refused drop: why the dragged stat stays with its owner. The dragged item stays put. */
export function StatDropRefusalNotice({ refusal, placeholders, onDismiss }: {
  refusal: StatDropRefusal;
  placeholders: Placeholder[];
  onDismiss: () => void;
}) {
  const { t } = useTranslation('editor');
  const text = (s: string) => <PlaceholderText text={s} placeholders={placeholders} />;
  const bold = (s: string) => <strong>{text(s)}</strong>;
  const line = (): ReactNode => {
    if (refusal.reason === 'held') {
      return (
        <Trans
          t={t}
          i18nKey={($) => $.editor.worldStatTree.held}
          components={{ reason: text(heldReasonText(refusal.held, refusal.owner)) }}
        />
      );
    }
    const name = bold(refusal.name);
    switch (refusal.reason) {
      case 'duplicate':
        return refusal.owner === null
          ? <Trans t={t} i18nKey={($) => $.editor.worldStatTree.duplicateWorld} components={{ name }} />
          : <Trans t={t} i18nKey={($) => $.editor.worldStatTree.duplicateOwner} components={{ owner: text(refusal.owner), name }} />;
      case 'blueprint-linked':
        return (
          <Trans
            t={t}
            i18nKey={($) => $.editor.worldStatTree.blueprintLinked}
            count={refusal.owners.length}
            components={{ name, owners: <>{joinedList(refusal.owners.map(bold))}</> }}
          />
        );
      case 'root':
        return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.root} components={{ name }} />;
      case 'read':
      case 'into-blueprints': {
        const { reader } = refusal;
        const components = {
          name,
          owner: text(refusal.reason === 'read' ? refusal.owner ?? '' : ''),
          other: reader.kind === 'readByWorld' ? <></> : bold(readerName(reader)),
        };
        if (refusal.reason === 'into-blueprints') {
          switch (reader.kind) {
            case 'readByWorld': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.outOfBlueprints.readByWorld} components={components} />;
            case 'requires': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.outOfBlueprints.requires} components={components} />;
            case 'change': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.outOfBlueprints.change} components={components} />;
            case 'readBy': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.outOfBlueprints.readBy} components={components} />;
            case 'readByTrait': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.outOfBlueprints.readByTrait} components={components} />;
            case 'readByItem': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.outOfBlueprints.readByItem} components={components} />;
            case 'readByEffect': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.outOfBlueprints.readByEffect} components={components} />;
            case 'readBySkill': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.outOfBlueprints.readBySkill} components={components} />;
            case 'readByTool': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.outOfBlueprints.readByTool} components={components} />;
            case 'reads': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.outOfBlueprints.reads} components={components} />;
          }
        }
        if (refusal.owner === null) {
          switch (reader.kind) {
            case 'readByWorld': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.worldStat.readByWorld} components={components} />;
            case 'requires': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.worldStat.requires} components={components} />;
            case 'change': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.worldStat.change} components={components} />;
            case 'readBy': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.worldStat.readBy} components={components} />;
            case 'readByTrait': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.worldStat.readByTrait} components={components} />;
            case 'readByItem': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.worldStat.readByItem} components={components} />;
            case 'readByEffect': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.worldStat.readByEffect} components={components} />;
            case 'readBySkill': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.worldStat.readBySkill} components={components} />;
            case 'readByTool': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.worldStat.readByTool} components={components} />;
            case 'reads': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.worldStat.reads} components={components} />;
          }
        }
        switch (reader.kind) {
          case 'readByWorld': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.ownerStat.readByWorld} components={components} />;
          case 'requires': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.ownerStat.requires} components={components} />;
          case 'change': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.ownerStat.change} components={components} />;
          case 'readBy': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.ownerStat.readBy} components={components} />;
          case 'readByTrait': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.ownerStat.readByTrait} components={components} />;
          case 'readByItem': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.ownerStat.readByItem} components={components} />;
          case 'readByEffect': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.ownerStat.readByEffect} components={components} />;
          case 'readBySkill': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.ownerStat.readBySkill} components={components} />;
          case 'readByTool': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.ownerStat.readByTool} components={components} />;
          case 'reads': return <Trans t={t} i18nKey={($) => $.editor.worldStatTree.ownerStat.reads} components={components} />;
        }
      }
    }
  };
  return <DropRefusalNotice onDismiss={onDismiss}>{line()}</DropRefusalNotice>;
}

/**
 * The Stats tab's folder tree: the world's stats, and a node for each entity that owns a stat, a stat group or a
 * stat Link, holding them. A node drags like a group among the world's items; a stat or group drags across
 * owners with its ids kept, and a Blueprint dropped on an entity links it (Advanced). `world` acts on the world's
 * rows; an entity's rows act on that entity.
 */
const WorldStatTree = ({ tree, selectedId, onSelect, world, emptyHint, collapse }: {
  tree: OwnedStatTree;
  selectedId: string | null;
  onSelect: (id: string) => void;
  world: StatRowActions;
  emptyHint: ReactNode;
  /** The host's collapsed groups, which outlive the tree. */
  collapse?: TreeCollapse;
}) => {
  const stats = useAuthoredWorld('stats');
  const statGroups = useAuthoredWorld('statGroups');
  const traits = useAuthoredWorld('traits');
  const traitGroups = useAuthoredWorld('traitGroups');
  const entities = useAuthoredWorld('entities');
  const worldScripts = useAuthoredWorld('scripts');
  const tools = useAuthoredWorld('tools');
  const items = useAuthoredWorld('items');
  const effects = useAuthoredWorld('effects');
  const effectGroups = useAuthoredWorld('effectGroups');
  const skills = useAuthoredWorld('skills');
  const skillGroups = useAuthoredWorld('skillGroups');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { setStats, setStatGroups, editEntity } = useWorldActions();
  const readWorld = useReadWorld();
  const { advanced } = useEditorMode();
  const [refusal, setRefusal] = useState<StatDropRefusal | null>(null);
  const { ask: askRemoveOwned, dialog: removeOwnedDialog } = useOwnedStatDelete();
  const dropWorld = useMemo(
    () => ({
      stats, statGroups, traits, traitGroups, entities, placeholders, scripts: worldScripts,
      tools, items, effects, effectGroups, skills, skillGroups,
    }),
    [stats, statGroups, traits, traitGroups, entities, placeholders, worldScripts, tools, items, effects, effectGroups, skills, skillGroups],
  );

  /** An entity row's buttons, writing to its entity. A link's row passes the link's id. */
  const entityActions = (entityId: string): StatRowActions => {
    const owner = entities.find((e) => e.id === entityId);
    const realId = (id: string) => tree.owned.get(id)?.id ?? id;
    const isLink = (id: string) => !!owner?.statLinks?.some((l) => l.id === id);
    return {
      onRemoveStat: (id) => askRemoveOwned(
        entityId, (e) => (isLink(id) ? removeStatLink(e, id) : removeOwnedStat(e, realId(id))), owner?.stats?.find((s) => s.id === realId(id))?.name,
      ),
      onRemoveGroup: (id) => askRemoveOwned(
        entityId, (e) => (isLink(id) ? removeStatLink(e, id) : removeEntityStatGroup(e, realId(id))), owner?.statGroups?.find((g) => g.id === realId(id))?.name,
      ),
      onDuplicate: (id) => {
        if (!owner) return;
        const res = duplicateOwnedStatNode(owner, realId(id));
        if (res.newId === realId(id)) return;
        editEntity(entityId, () => res.entity);
        onSelect(ownedStatRowId(entityId, res.newId));
      },
      onDetach: (linkId) => {
        const res = owner && detachStatLink({ stats, statGroups }, owner, linkId);
        if (!res) return;
        editEntity(entityId, () => res.entity);
        onSelect(ownedStatRowId(entityId, res.newId));
      },
    };
  };

  const adapter: SortableTreeAdapter<FlatStatRow> = {
    visibleDeps: [tree],
    rowDeps: [],
    rowInputs: (node) => {
      const owned = tree.owned.get(node.id);
      const entity = tree.entityNodes.get(node.id);
      return [owned, entity, chipInput(placeholders, node.group?.name, node.leaf?.name, entity?.name, owned?.linked?.link.originalName)];
    },
    placeholders,
    getVisible: (collapsed) => ownedStatRows(tree, collapsed),
    projectDepth: (visible, activeId, overId, offsetLeft) =>
      getOwnedStatDropProjection(tree, visible, activeId, overId, offsetLeft, TREE_INDENT)?.depth ?? null,
    onDrop: (activeId, overId, offsetLeft, collapsed) => {
      // Linking is Advanced only; existing items still drag in Simple.
      const next = applyOwnedStatDrop(
        dropWorld, collapsed, activeId, overId, offsetLeft, TREE_INDENT,
        { createLinks: advanced, emptySystemNodes: advanced, readerWorld: readWorld() },
      );
      if (!next) return;
      if (next.kind === 'refused') {
        setRefusal(next.refusal);
        return;
      }
      setRefusal(null);
      if (next.world) {
        setStatGroups(next.world.groups);
        setStats(next.world.stats);
      }
      for (const entity of next.entities) editEntity(entity.id, () => entity);
      const after = next.rowIds.get(activeId);
      if (selectedId === activeId && after && after !== activeId) onSelect(after);
    },
    rowSpec: (node, select) => {
      const entity = tree.entityNodes.get(node.id);
      if (entity) {
        return {
          ...entityOwnerRow(entity),
          label: <PlaceholderText text={entity.name} placeholders={placeholders} />,
        };
      }
      const owned = tree.owned.get(node.id);
      return statRowSpec(node, select, owned?.linked, placeholders, owned ? entityActions(owned.entityId) : world);
    },
  };

  if (!tree.stats.length && !tree.groups.length) return <>{emptyHint}</>;
  return (
    <>
      {refusal && <StatDropRefusalNotice refusal={refusal} placeholders={placeholders} onDismiss={() => setRefusal(null)} />}
      <SortableTree adapter={adapter} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected />
      {removeOwnedDialog}
    </>
  );
};

export default WorldStatTree;
