import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { Pencil, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ListDetailBack, ListDetailFirstRow } from '@/components/ui/list-detail';
import { Hint, Meta } from '@/components/ui/typography';
import type { DetailSideAdapter, ListEditorAdapter, ListSideAdapter, ListToolbarAdapter } from '@/components/listEditorHooks';
import { HintInfo } from '@/components/SettingsRows';
import { AvailabilityFields } from '@/components/modals/ToolsTab';
import { ToolEditor, type WorldToolCode } from '@/components/modals/ToolEditor';
import { ToolTryIt, type TryItWorld } from '@/components/modals/ToolTryIt';
import { toolSummary } from '@/components/modals/toolsView';
import { useAuthoredWorld, useAuthoredWorldStore, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { i18n } from '@/i18n/instance';
import { useSettings } from '@/contexts/SettingsContext';
import { focusOn, useHelpFocus } from '@/lib/formaquestion/helpFocus';
import { statBoxLookups, traitBoxSelf } from '@/lib/codeWorldLookup';
import { useCodeUseReveal } from '@/lib/codeUseReveal';
import { useScriptWorldNames } from '@/lib/useScriptWorldNames';
import { blankTool, finishDraft } from '@/lib/tools/toolDraft';
import type { WorldToolDraft } from '@/lib/tools/worldToolDraft';
import { tryWorldToolScript } from '@/lib/tools/worldToolTry';
import type { ToolSnapshot } from '@/lib/tools/toolSnapshot';
import { reorderTools, worldToolClash, type WorldToolClash } from '@/lib/tools/worldTools';
import { randomUUID } from '@/lib/uuid';
import type { Tool } from '@/types';

/** The ⓘ beside the Tools heading. */
export const toolsInfo = (): string => i18n.t(($) => $.editor.useWorldToolsAdapter.toolsInfo);

/** The line that names the Tool a World Tool replaces in its world. */
export function clashNote(clash: WorldToolClash | null): string | null {
  if (!clash) return null;
  return clash.kind === 'catalog'
    ? i18n.t(($) => $.editor.useWorldToolsAdapter.clashBuiltIn, { name: clash.name })
    : i18n.t(($) => $.editor.useWorldToolsAdapter.clashYours, { name: clash.name });
}

/** What a World Tool's script box completes against: the world's names, unsaved edits included, and its card lookup. */
export function useWorldToolCode(): WorldToolCode {
  const store = useAuthoredWorldStore();
  const placeholders = useDerivedWorld('allPlaceholders');
  const placementLetters = useDerivedWorld('placementLetters');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const { names, placeholderPlaces } = useScriptWorldNames();
  // The lookup reads the world when a card asks, and builds once for each world it asks about.
  const built = useRef<{ world: unknown; lookups: ReturnType<typeof statBoxLookups> } | null>(null);
  return useMemo<WorldToolCode>(() => ({
    names, placeholderPlaces, lookup: (timing) => {
      const world = store.getSnapshot();
      if (built.current?.world !== world) {
        built.current = {
          world,
          lookups: statBoxLookups({
            ...world, worldScripts: world.scripts, worldTools: world.tools,
            placeholders, placementLetters, placeholderOwners,
          }),
        };
      }
      return built.current.lookups({ owner: null, timing, self: traitBoxSelf('', '') });
    },
  }), [names, placeholderPlaces, store, placeholders, placementLetters, placeholderOwners]);
}

/** Reports the Tool a draft edits, for Formaquestion. The editor is shared with Settings, whose Tools are no world items. */
function DraftFocus({ tool }: { tool: Tool }) {
  useHelpFocus(focusOn('tool', tool));
  return null;
}

/** The selected World Tool as it reads: its handler, the clash, availability, description and Try It. */
function WorldToolDetail({ tool, clash, world, onChange }: {
  tool: Tool;
  clash: string | null;
  world: TryItWorld;
  onChange: (tool: Tool) => void;
}) {
  useHelpFocus(focusOn('tool', tool));
  return (
    <div className="flex flex-col gap-3 min-w-0">
      <ListDetailFirstRow align="center">
        <div className="min-w-0">
          <h3 className="text-label font-medium font-mono break-all">{tool.name}</h3>
          <Meta as="p">{toolSummary(tool)}</Meta>
        </div>
      </ListDetailFirstRow>
      {clash && <Hint role="note">{clash}</Hint>}
      <AvailabilityFields tool={tool} onChange={onChange} offeredTo />
      <Hint className="whitespace-pre-wrap">{tool.description}</Hint>
      <ToolTryIt key={tool.id} tool={tool} world={world} />
    </div>
  );
}

/** The unsaved draft, held by the caller: the World Editor's store, so it outlives the tab. */
export type ToolDraftState = {
  draft: WorldToolDraft | null;
  setDraft: Dispatch<SetStateAction<WorldToolDraft | null>>;
};

type ToolsSelection = { selectedId: string | null; onSelect: (id: string | null) => void };

// A draft belongs to the row it opened on; another selection leaves it.
const draftFor = (draft: WorldToolDraft | null, selectedId: string | null) =>
  (draft && draft.tool.id === selectedId ? draft : null);

export const holdsTool = (id: string, tools: readonly Tool[], draft: WorldToolDraft | null) =>
  tools.some((tool) => tool.id === id) || draft?.tool.id === id;

function useAddTool(onSelect: (id: string | null) => void, setDraft: ToolDraftState['setDraft']) {
  return (name: string) => {
    const tool = { ...blankTool(randomUUID()), name };
    setDraft({ tool, editTab: 'definition', kept: {}, saved: false });
    onSelect(tool.id);
  };
}

/** What the Tools toolbar reads: it draws no row. */
export function useWorldToolsToolbar({ onSelect, setDraft }: Pick<ToolsSelection, 'onSelect'> & Pick<ToolDraftState, 'setDraft'>): ListToolbarAdapter {
  const { t } = useTranslation('editor');
  const worldTools = useAuthoredWorld('tools');
  return {
    add: { label: t(($) => $.editor.useWorldToolsAdapter.addTool), onAdd: useAddTool(onSelect, setDraft) },
    placeholder: t(($) => $.editor.useWorldToolsAdapter.searchTools),
    isEmpty: worldTools.length === 0,
  };
}

/** The Tools tab's list: the world's Tools in run order, and the row of an unsaved draft. A drag reorders them. */
export function useWorldToolsList({ selectedId, onSelect, draft, setDraft }: ToolsSelection & ToolDraftState): ListSideAdapter {
  const { t } = useTranslation(['editor', 'shared']);
  const worldTools = useAuthoredWorld('tools');
  const { setWorldTools } = useWorldActions();
  const openDraft = draftFor(draft, selectedId);

  const remove = (id: string) => {
    setWorldTools(worldTools.filter((t) => t.id !== id));
    if (draft?.tool.id === id) setDraft(null);
    if (selectedId === id) onSelect(null);
  };
  const add = useAddTool(onSelect, setDraft);

  return {
    rows: () => [
      ...worldTools.map((tool) => ({
        id: tool.id, name: tool.name, labelClass: 'font-mono', sortable: true,
        actions: [{ icon: <X className="h-4 w-4" />, destructive: true, title: t(($) => $.shared.buttons.delete), onClick: () => remove(tool.id) }],
      })),
      ...(openDraft && !openDraft.saved ? [{ id: openDraft.tool.id, name: openDraft.tool.name || t(($) => $.editor.useWorldToolsAdapter.newTool), actions: [] }] : []),
    ],
    names: { placeholders: [] },
    noun: 'tools',
    onReorder: (activeId, overId) => {
      const next = reorderTools(worldTools, activeId, overId);
      if (next !== worldTools) setWorldTools([...next]);
    },
    add: { label: t(($) => $.editor.useWorldToolsAdapter.addTool), onAdd: add },
    placeholder: t(($) => $.editor.useWorldToolsAdapter.searchTools),
    holds: (id) => holdsTool(id, worldTools, draft),
    isEmpty: worldTools.length === 0 && !openDraft,
    emptyHint: (
      <Hint className="p-3">{t(($) => $.editor.useWorldToolsAdapter.emptyHint)}</Hint>
    ),
  };
}

/** The Edit button under a Tool that reads with no draft open. */
export function useWorldToolsFooter({ selectedId, draft, setDraft }: Pick<ToolsSelection, 'selectedId'> & ToolDraftState): ReactNode {
  const { t } = useTranslation('editor');
  const worldTools = useAuthoredWorld('tools');
  const tool = worldTools.find((t) => t.id === selectedId);
  if (!tool || draftFor(draft, selectedId)) return undefined;
  return (
    <Button
      variant="outline" size="sm"
      onClick={() => setDraft({ tool: structuredClone(tool), editTab: 'definition', kept: {}, saved: true })}
    >
      <Pencil className="h-4 w-4 mr-1" />{t(($) => $.editor.useWorldToolsAdapter.edit)}
    </Button>
  );
}

/**
 * The Tools tab's detail: a Tool reads with its availability and Try It; Edit opens the Settings Tool editor
 * as a draft, and only Save Tool writes the world (Q21).
 */
export function useWorldToolsDetail({ selectedId, onSelect, snapshot, draft, setDraft }: ToolsSelection & ToolDraftState & {
  /** The world as the editor holds it, for Try It and the Variable menu. */
  snapshot: () => ToolSnapshot;
}): DetailSideAdapter {
  const { t } = useTranslation('editor');
  const worldTools = useAuthoredWorld('tools');
  const { setWorldTools } = useWorldActions();
  const { userTools } = useSettings();
  // Try It reads the world's names as the Scripts tab's boxes do, unsaved edits included.
  const { world: foldWorld } = useScriptWorldNames();
  const world = useMemo<TryItWorld>(() => ({
    // A new function per world change: the editor memoizes the snapshot on it.
    snapshot: () => snapshot(), open: true, runScript: (tool, argsText, options) => tryWorldToolScript(tool, argsText, foldWorld, options),
  }), [snapshot, foldWorld]);
  const worldCode = useWorldToolCode();
  const byId = useMemo(() => new Map(worldTools.map((tool) => [tool.id, tool])), [worldTools]);
  const clashFor = useCallback((tool: Tool) => clashNote(worldToolClash(tool, userTools)), [userTools]);
  const openDraft = draftFor(draft, selectedId);
  // A Find All Uses row bound for the selected Tool opens its script, the only place the code reads.
  const reveal = useCodeUseReveal(selectedId ?? '', null, 'tool');
  useEffect(() => {
    const tool = reveal && byId.get(reveal.rowId);
    if (!tool) return;
    setDraft((now) => (now?.tool.id === tool.id
      ? { ...now, editTab: 'handler' }
      : { tool: structuredClone(tool), editTab: 'handler', kept: {}, saved: true }));
  }, [reveal, byId, setDraft]);

  const write = (tool: Tool) => setWorldTools(byId.has(tool.id)
    ? worldTools.map((t) => (t.id === tool.id ? tool : t))
    : [...worldTools, tool]);

  const detail = (id: string | null) => {
    if (openDraft) {
      const { tool, saved } = openDraft;
      return (
        <>
          <DraftFocus key={tool.id} tool={tool} />
          <ToolEditor
            draft={tool}
            onDraftChange={(next, kept = openDraft.kept) => setDraft({ ...openDraft, tool: next, kept })}
            keptHandlers={openDraft.kept}
            editTab={openDraft.editTab}
            onEditTabChange={(editTab) => setDraft({ ...openDraft, editTab })}
            userTools={worldTools}
            home="world"
            // A new draft's row leaves the list with the selection, so only a saved Tool's draft can be left and reopened.
            back={saved ? <ListDetailBack /> : undefined}
            nameNote={clashFor(tool)}
            worldCode={worldCode}
            editing={saved}
            world={world}
            fullscreen={false}
            fullscreenButton={null}
            onCancel={() => {
              setDraft(null);
              if (!saved) onSelect(null);
            }}
            onSave={() => {
              write(finishDraft(tool));
              setDraft(null);
            }}
          />
        </>
      );
    }
    const tool = id ? byId.get(id) : undefined;
    if (tool) return <WorldToolDetail key={tool.id} tool={tool} clash={clashFor(tool)} world={world} onChange={write} />;
    return (
      <div className="flex items-center gap-2">
        <span className="font-medium">{t(($) => $.editor.useWorldToolsAdapter.tools)}</span>
        <HintInfo field={t(($) => $.editor.useWorldToolsAdapter.tools)}>{toolsInfo()}</HintInfo>
      </div>
    );
  };

  return {
    detail,
    fills: () => !!openDraft,
    holds: (id) => holdsTool(id, worldTools, draft),
  };
}

/** The Tools tab as one List Editor adapter, its draft held here. */
export function useWorldToolsAdapter({ selectedId, onSelect, snapshot }: ToolsSelection & {
  snapshot: () => ToolSnapshot;
}): ListEditorAdapter {
  const [draft, setDraft] = useState<WorldToolDraft | null>(null);
  const state = { selectedId, onSelect, draft, setDraft };
  const footer = useWorldToolsFooter(state);
  return {
    ...useWorldToolsList(state),
    ...useWorldToolsDetail({ ...state, snapshot }),
    footer: () => footer,
  };
}
