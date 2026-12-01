import { useState } from 'react';
import { Save, Shield } from 'lucide-react';
import { EditorRow, EditorRowList } from '@/components/EditorRow';
import { GroupIcon } from '@/lib/elementIcons';
import { entityOwnerRow } from '@/managers/entityOwnerRow';
import { organizingGroupRow } from '@/managers/organizingGroupRow';
import { SortableTree, type SortableTreeAdapter } from '@/managers/SortableTree';
import GroupFooterActions from '@/managers/GroupFooterActions';
import { DetailFooter, DetailFooterScope } from '@/components/ui/detail-footer';
import { SortableList, type SortableListItem } from '@/components/SortableList';
import { SaveList, type SaveListItem } from '@/components/modals/SaveList';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Meta } from '@/components/ui/typography';
import { ScrollArea } from '@/components/ui/scroll-area';
import { randomUUID } from '@/lib/uuid';

interface EditorSampleItem extends SortableListItem {
  kind: 'Character' | 'Location';
}

const EDITOR_ITEMS: EditorSampleItem[] = [
  { id: 'archivist', name: 'The Clockwork Archivist With a Deliberately Long Name', kind: 'Character' },
  { id: 'harbor', name: 'Moonwake Harbor', kind: 'Location' },
  { id: 'keeper', name: 'Keeper of the Third Lantern', kind: 'Character' },
  { id: 'observatory', name: 'The Old Observatory Above the Salt Marsh', kind: 'Location' },
  { id: 'courier', name: 'Brasswing Courier', kind: 'Character' },
  { id: 'market', name: 'Tidemark Night Market', kind: 'Location' },
  { id: 'cartographer', name: 'The Cartographer Without a Map', kind: 'Character' },
  { id: 'vault', name: 'Flooded Archive Vault', kind: 'Location' },
];

const SAVE_ITEMS: SaveListItem[] = [
  { id: 'dockside', name: 'A Dockside Promise', timestamp: Date.UTC(2026, 8, 6, 21, 14), gameTime: 3.4 },
  { id: 'autosave', name: 'Moonwake Harbor — Before the Storm Reaches the Western Breakwater', timestamp: Date.UTC(2026, 8, 6, 20, 42), gameTime: 3.1, isAutosave: true },
  { id: 'lantern', name: 'The Third Lantern', timestamp: Date.UTC(2026, 8, 5, 2, 8), gameTime: 2.6 },
  { id: 'marsh', name: 'Crossing the Salt Marsh', timestamp: Date.UTC(2026, 8, 4, 23, 51), gameTime: 2.2 },
  { id: 'ledger', name: 'The Keeper’s Ledger', timestamp: Date.UTC(2026, 8, 4, 22, 17), gameTime: 1.8 },
  { id: 'bell', name: 'When the Observatory Bell Rang', timestamp: Date.UTC(2026, 8, 3, 5, 33), gameTime: 1.4 },
  { id: 'key', name: 'A Brass Key in the Rain', timestamp: Date.UTC(2026, 8, 3, 4, 12), gameTime: 0.9 },
  { id: 'arrival', name: 'Arrival at Tidemark', timestamp: Date.UTC(2026, 8, 3, 3, 4), gameTime: 0.3 },
];

const PINNED_ID = 'pinned-settings';

function WorldEditorListReference() {
  const [items, setItems] = useState(EDITOR_ITEMS);
  const [selectedId, setSelectedId] = useState<string | null>(EDITOR_ITEMS[0].id);
  const selected = items.find((item) => item.id === selectedId) ?? null;

  const remove = (id: string) => {
    setItems((current) => {
      const next = current.filter((item) => item.id !== id);
      if (selectedId === id) setSelectedId(next[0]?.id ?? null);
      return next;
    });
  };

  const duplicate = (id: string) => {
    setItems((current) => {
      const index = current.findIndex((item) => item.id === id);
      if (index < 0) return current;
      const source = current[index];
      const copy = { ...source, id: randomUUID(), name: `${source.name} Copy` };
      return [...current.slice(0, index + 1), copy, ...current.slice(index + 1)];
    });
  };

  const rename = (name: string) => {
    if (!selected) return;
    setItems((current) => current.map((item) => item.id === selected.id ? { ...item, name } : item));
  };

  return (
    <Card role="region" aria-labelledby="world-editor-list-title">
      <CardHeader>
        <CardTitle id="world-editor-list-title" className="text-heading">World Editor List</CardTitle>
        <CardDescription>Shows editor rows with sorting, details, selection and row actions</CardDescription>
      </CardHeader>
      <CardContent className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(14rem,0.8fr)]">
        <ScrollArea type="always" className="h-64 rounded-md border p-1">
          {/* A pinned entry: never drags, never filters out, and opens the list's own settings. */}
          <EditorRowList className="mb-1 border-b pb-1">
            <EditorRow
              grip={false}
              selected={selectedId === PINNED_ID}
              onSelect={() => setSelectedId(PINNED_ID)}
              selectionLabel="Select Sample Settings"
              icon={<Shield className="h-4 w-4" aria-hidden />}
              label="Sample Settings"
              actions={[]}
            />
          </EditorRowList>
          <SortableList
            items={items}
            selectedId={selectedId}
            meta={(item) => ({ text: item.kind, title: `${item.kind} item` })}
            onSelect={setSelectedId}
            onRemove={remove}
            onDuplicate={duplicate}
            onReorder={setItems}
          />
        </ScrollArea>
        <div className="min-w-0 space-y-2 rounded-md border bg-muted/20 p-4">
          <Label htmlFor="reference-selected-name">Selected Name</Label>
          <Input
            id="reference-selected-name"
            aria-label="Selected Name"
            value={selected?.name ?? ''}
            onChange={(event) => rename(event.target.value)}
            disabled={!selected}
          />
          <Meta as="p">
            {selected ? `Editing a ${selected.kind.toLowerCase()} sample.` : selectedId === PINNED_ID ? 'The pinned entry opens settings for the whole list.' : 'Select an item.'}
          </Meta>
        </div>
      </CardContent>
    </Card>
  );
}

// A purpose group beside organizing groups, in the order a tree draws them.
const GROUP_SAMPLES = [
  { id: 'purpose', name: 'Origin', depth: 0 },
  { id: 'gear', name: 'Gear', depth: 0, count: 3 },
  { id: 'tools', name: 'Tools for the Long Walk Across the Salt Marsh', depth: 1, count: 12 },
  { id: 'spare', name: 'Spare Parts', depth: 1, count: 0 },
  { id: 'owner', name: 'Odd Wick', depth: 0, entity: {} },
];

function GroupRowReference() {
  const [selectedId, setSelectedId] = useState('tools');
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const [status, setStatus] = useState('No group action yet');
  const selected = GROUP_SAMPLES.find((sample) => sample.id === selectedId);
  const toggle = (id: string) => setFolded((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  // Samples are in tree order, so a folded group hides the deeper rows that follow it.
  let foldedDepth = Infinity;
  const visible = GROUP_SAMPLES.filter(({ id, depth }) => {
    if (depth > foldedDepth) return false;
    foldedDepth = folded.has(id) ? depth : Infinity;
    return true;
  });

  return (
    <Card role="region" aria-labelledby="group-row-title">
      <CardHeader>
        <CardTitle id="group-row-title" className="text-heading">Group Rows</CardTitle>
        <CardDescription>Shows a trait group above divider headers for an owner and for sorting groups, with footer actions</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <EditorRowList>
          {visible.map(({ id, name, depth, count, entity }) => (
            <EditorRow
              key={id}
              depth={depth}
              {...(entity
                ? entityOwnerRow(entity)
                : count === undefined
                  ? { lead: 'chevron', collapseLabels: ['Expand group', 'Collapse group'], icon: <GroupIcon className="h-4 w-4 shrink-0" />, labelClass: 'font-medium' }
                  : organizingGroupRow(count))}
              label={name}
              selected={selectedId === id}
              onSelect={() => setSelectedId(id)}
              selectionLabel={`Select ${name}`}
              collapsed={folded.has(id)}
              onToggleCollapse={() => toggle(id)}
            />
          ))}
        </EditorRowList>
        <DetailFooterScope>
          {selected?.count !== undefined && (
            <GroupFooterActions
              onDelete={() => setStatus(`Deleted “${selected.name}”.`)}
              onDuplicate={() => setStatus(`Duplicated “${selected.name}”.`)}
            />
          )}
          <DetailFooter />
        </DetailFooterScope>
        <Meta as="p" aria-live="polite">{status}</Meta>
      </CardContent>
    </Card>
  );
}

function SaveLoadListReference() {
  const [rows, setRows] = useState(SAVE_ITEMS);
  const [saveName, setSaveName] = useState('New Tidemark Save');
  const [status, setStatus] = useState('Select a save to load it.');

  const save = () => {
    const name = saveName.trim();
    if (!name) return;
    setRows((current) => [{ id: randomUUID(), name, timestamp: Date.now(), gameTime: 3.5 }, ...current]);
    setStatus(`Saved “${name}”.`);
  };

  return (
    <Card role="region" aria-labelledby="save-load-list-title">
      <CardHeader>
        <CardTitle id="save-load-list-title" className="text-heading">Save and Load List</CardTitle>
        <CardDescription>Shows save rows with timestamps, game time, ordering and row actions</CardDescription>
      </CardHeader>
      <CardContent className="min-w-0 space-y-3">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
          <Input
            aria-label="Save Name"
            value={saveName}
            onChange={(event) => setSaveName(event.target.value)}
            className="min-w-0 flex-1"
          />
          <Button onClick={save} disabled={!saveName.trim()} className="gap-2 sm:shrink-0">
            <Save className="h-4 w-4" /> Save
          </Button>
        </div>
        <ScrollArea type="always" className="h-64 rounded-md border">
          <div className="flex flex-col gap-2 p-1">
            <SaveList
              rows={rows}
              onPick={(row) => setStatus(`Loaded “${row.name}”.`)}
              onExport={(row) => setStatus(`Prepared “${row.name}” for export.`)}
              onDelete={(row) => {
                setRows((current) => current.filter((item) => item.id !== row.id));
                setStatus(`Deleted “${row.name}”.`);
              }}
              onReorder={setRows}
            />
          </div>
        </ScrollArea>
        <Meta as="p" aria-live="polite">{status}</Meta>
      </CardContent>
    </Card>
  );
}

type GriplessSample = { id: string; depth: number; name: string; count?: number };
const GRIPLESS_SAMPLES: GriplessSample[] = [
  { id: 'before', depth: 0, name: 'Before the AI', count: 1 },
  { id: 'tide', depth: 1, name: 'Tide · Before the AI' },
  { id: 'after', depth: 0, name: 'After the AI', count: 2 },
  { id: 'weather', depth: 1, name: 'World · After the AI' },
  { id: 'warmth', depth: 1, name: 'Warmth · After the AI' },
];

/** A tree whose group rows leave no grip slot, as the Scripts tab's Turn view draws it. */
function GriplessGroupRowReference() {
  const [selectedId, setSelectedId] = useState<string | null>('weather');
  const adapter: SortableTreeAdapter<GriplessSample> = {
    visibleDeps: [],
    rowDeps: [],
    placeholders: [],
    getVisible: (collapsed) => {
      let hidden = false;
      return GRIPLESS_SAMPLES.filter((sample) => {
        if (sample.count !== undefined) hidden = collapsed.has(sample.id);
        return sample.count !== undefined || !hidden;
      });
    },
    gripless: 'groups',
    projectDepth: () => null,
    onDrop: () => {},
    rowSpec: (node) => (node.count !== undefined
      ? {
        lead: 'chevron', collapseLabels: [`Expand ${node.name}`, `Collapse ${node.name}`], heading: 'folder', label: node.name,
        meta: String(node.count), fixed: true,
      }
      : { lead: 'none', label: node.name }),
  };
  return (
    <Card role="region" aria-labelledby="gripless-group-row-title">
      <CardHeader>
        <CardTitle id="gripless-group-row-title" className="text-heading">Gripless Group Rows</CardTitle>
        <CardDescription>Shows group rows with no grip slot, their chevrons at the left edge and the guides under them</CardDescription>
      </CardHeader>
      <CardContent>
        <SortableTree adapter={adapter} selectedId={selectedId} onSelect={setSelectedId} />
      </CardContent>
    </Card>
  );
}

export function RichListReferences() {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <WorldEditorListReference />
      <SaveLoadListReference />
      <GroupRowReference />
      <GriplessGroupRowReference />
    </div>
  );
}
