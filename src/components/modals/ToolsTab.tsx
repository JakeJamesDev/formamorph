import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Copy, Maximize2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { toastError } from '@/lib/linkToast';
import { i18n } from '@/i18n/instance';
import { formatList } from '@/i18n/formatLocale';
import type { AIRequestType, Intent, Tool, ToolEnabledMap, ToolParam } from '@/types';
import { INTENTS, toolIntents } from '@/lib/formaquestion/intents';
import { Button } from '@/components/ui/button';
import { CompactSelectionRow } from '@/components/ui/compact-selection-row';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MultiSelect, type MultiSelectOption } from '@/components/ui/multi-select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tip } from '@/components/ui/tooltip';
import { Hint, Meta } from '@/components/ui/typography';
import { PROMPT_TAB_REQUESTS, REQUEST_LABELS } from '@/lib/promptGroups';
import { DEFAULT_TOOL_CALL_LIMIT } from '@/contexts/settingsDefaults';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ActionIcon } from '@/lib/actionIcons';
import { downloadBlob } from '@/lib/downloadBlob';
import { importPackFile } from '@/lib/importFiles';
import { randomUUID } from '@/lib/uuid';
import { cn } from '@/lib/utils';
import { isCatalogToolId } from '@/lib/tools/toolCatalog';
import { buildToolPack, copyTool, parseToolPack, planToolImport } from '@/lib/tools/toolPack';
import { userCanStore } from '@/lib/tools/toolValidation';
import { blankTool, finishDraft } from '@/lib/tools/toolDraft';
import type { OfferedFunction } from '@/lib/tools/toolSchema';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import type { ToolSnapshot } from '@/lib/tools/toolSnapshot';
import { sampleToolSnapshot } from '@/lib/tools/sampleToolSnapshot';
import { toolSummary, type ToolsView } from './toolsView';
import { ToolEditor } from './ToolEditor';
import { ToolTryIt, type TryItWorld } from './ToolTryIt';

export interface ToolFileTransfer {
  readImportPack: () => Promise<string | null>;
  writeExportPack: (contents: string, filename: string) => void;
}

const iconButton = 'rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40';

/** The prompts a Tool can be offered to, in the Prompts rail's order. */
const offerOptions = (): MultiSelectOption[] => Object.values(PROMPT_TAB_REQUESTS)
  .map((kind) => ({ value: kind, label: REQUEST_LABELS[kind] }));

/** Max Calls per Request: a blank field is the default. */
function CallLimitField({ callLimit, defaultLimit, maxLimit, onChange }: {
  callLimit: number | undefined;
  defaultLimit: number;
  maxLimit?: number;
  onChange: (limit: number | undefined) => void;
}) {
  const { t } = useTranslation('game');
  const id = useId();
  const setLimit = (text: string) => {
    const limit = Number.parseInt(text.replace(/\D/g, ''), 10);
    onChange(limit >= 1 ? limit : undefined);
  };
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`${id}-limit`}>{t(($) => $.game.toolsTab.maxCallsPerRequest)}</Label>
      <Hint id={`${id}-limit-hint`}>
        {maxLimit === undefined
          ? t(($) => $.game.toolsTab.callLimitHint, { limit: defaultLimit })
          : t(($) => $.game.toolsTab.callLimitHintWithMax, { max: maxLimit, limit: defaultLimit })}
      </Hint>
      <Input
        id={`${id}-limit`} className="w-24" inputMode="numeric" placeholder={String(defaultLimit)}
        aria-describedby={`${id}-limit-hint`}
        value={callLimit?.toString() ?? ''} onChange={(e) => setLimit(e.target.value)}
      />
    </div>
  );
}

/** An Intent in the words of the Sort Questions docs. */
function intentLabel(intent: Intent): string {
  switch (intent) {
    case 'Chat': return i18n.t(($) => $.game.toolsTab.intentChat);
    case 'Help': return i18n.t(($) => $.game.toolsTab.intentHelp);
    case 'Code': return i18n.t(($) => $.game.toolsTab.intentCode);
    case 'World': return i18n.t(($) => $.game.toolsTab.intentWorld);
    case 'Create': return i18n.t(($) => $.game.toolsTab.intentCreate);
  }
}

/**
 * Offered To and Max Calls per Request, written on each change. Where one request takes every Tool, the limit
 * alone, or with `intents` the Intents that send the Tool beside it.
 */
export function AvailabilityFields({ tool, onChange, offeredTo, intents = false }: { tool: Tool; onChange: (tool: Tool) => void; offeredTo: boolean; intents?: boolean }) {
  const { t, i18n: { language } } = useTranslation('game');
  const id = useId();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the labels read the catalog, so they follow the language
  const intentOptions = useMemo((): MultiSelectOption[] => INTENTS.map((intent) => ({ value: intent, label: intentLabel(intent) })), [language]);
  const setLimit = (limit: number | undefined) => {
    const { callLimit: _, ...rest } = tool;
    onChange(limit === undefined ? rest : { ...rest, callLimit: limit });
  };
  const limit = <CallLimitField callLimit={tool.callLimit} defaultLimit={DEFAULT_TOOL_CALL_LIMIT} onChange={setLimit} />;
  if (intents) {
    return (
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex flex-col gap-1 min-w-0">
          <Label id={`${id}-intents`}>{t(($) => $.game.toolsTab.sortedAs)}</Label>
          <Hint>{t(($) => $.game.toolsTab.sortedAsHint)}</Hint>
          <MultiSelect
            aria-labelledby={`${id}-intents`} options={intentOptions} placeholder={t(($) => $.game.toolsTab.noQuestions)} allSelectedLabel={t(($) => $.game.toolsTab.allQuestions)}
            defaultValue={[...toolIntents(tool)]} onValueChange={(kinds) => onChange({ ...tool, intents: INTENTS.filter((intent) => kinds.includes(intent)) })}
          />
        </div>
        {limit}
      </div>
    );
  }
  if (!offeredTo) return limit;
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex flex-col gap-1 min-w-0">
        <Label id={`${id}-offered`}>{t(($) => $.game.toolsTab.offeredTo)}</Label>
        <Hint>{t(($) => $.game.toolsTab.offeredToHint)}</Hint>
        <MultiSelect
          aria-labelledby={`${id}-offered`} options={offerOptions()} placeholder={t(($) => $.game.toolsTab.noPrompts)} allSelectedLabel={t(($) => $.game.toolsTab.allPrompts)}
          defaultValue={tool.offeredTo} onValueChange={(kinds) => onChange({ ...tool, offeredTo: kinds as AIRequestType[] })}
        />
      </div>
      {limit}
    </div>
  );
}

/** A built-in function of the caller with no Tool handler. Only its switch and its call limit change. */
export interface FixedFunction extends OfferedFunction {
  /** What it does, in one line. */
  summary: string;
  /** The call limit a blank Max Calls per Request field means. */
  defaultCallLimit: number;
  /** The most calls the field takes. */
  maxCallLimit?: number;
}

/** The fixed functions of a Tools tab, listed first under Built-In. */
export interface FixedFunctions {
  functions: readonly FixedFunction[];
  onCallLimitChange: (id: string, limit: number | undefined) => void;
}

/** Each parameter's name, type and description, as plain text. */
function ParamList({ params }: { params: readonly ToolParam[] }) {
  const { t } = useTranslation('game');
  return (
    <div className="flex flex-col gap-1">
      <h4 className="text-label font-medium">{t(($) => $.game.toolsTab.parameters)}</h4>
      <ul className="flex flex-col gap-1">
        {params.map((param) => (
          <li key={param.name} className="text-helper">
            <span className="font-mono">{param.name}</span>
            <span className="text-muted-foreground">
              {param.required
                ? t(($) => $.game.toolsTab.paramType, { type: param.type })
                : t(($) => $.game.toolsTab.paramTypeOptional, { type: param.type })}
            </span>
            <p className="text-muted-foreground">{param.description}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The player's own Tools: the My Tools list, the editor, import and export. */
interface MyToolsProps {
  userTools: readonly Tool[];
  /** Saves a user Tool, or a catalog Tool's availability. */
  onSaveTool: (tool: Tool) => void;
  onDeleteTool: (id: string) => void;
  appVersion: string;
  fileTransfer?: ToolFileTransfer;
  /**
   * One request takes every Tool that is on, so no prompt preset is involved: no Offered To field, a new Tool
   * offered to no prompt, and a delete that names no preset.
   */
  singleRequest?: boolean;
}

interface ToolsTabProps {
  catalogTools: readonly Tool[];
  fixed?: FixedFunctions;
  /** The switches, keyed by Tool or function id. */
  enabledTools: ToolEnabledMap;
  /** Whether the endpoint the requests go to takes Tools. */
  toolsSupported: boolean;
  /** The notice when the endpoint does not take Tools. */
  unsupportedNote?: string;
  /** The global Tools switch in Settings → Output. Absent: the caller's requests do not read it. */
  toolsEnabled?: boolean;
  onSetEnabled: (id: string, on: boolean) => void;
  view: ToolsView;
  onViewChange: (view: ToolsView) => void;
  presetSelector?: ReactNode;
  fullscreen?: boolean;
  /** Absent: no full-screen button. */
  onToggleFullscreen?: () => void;
  /** The Tool Snapshot of the world the player has open. Absent, Try It runs on the sample world. */
  openWorld?: () => ToolSnapshot;
  /** Marks the My Tools header and the New Tool button as Take Me There targets. */
  targets?: { shareTools?: TargetAttribute; newTool?: TargetAttribute };
}

/**
 * A Tools tab: the fixed functions, the catalog and the player's own Tools with their switches, a read view of
 * the selected one, and the footer actions. Without the My Tools props, the list has no My Tools section.
 * Laid out like the stat Code Templates dialog.
 */
export function ToolsTab({
  catalogTools, fixed, userTools, enabledTools, toolsSupported, unsupportedNote, toolsEnabled, onSaveTool, onDeleteTool,
  onSetEnabled, view, onViewChange, presetSelector, fullscreen = false, onToggleFullscreen, appVersion, fileTransfer, singleRequest = false, openWorld, targets,
}: ToolsTabProps & (MyToolsProps | { [K in keyof MyToolsProps]?: undefined })) {
  const { t } = useTranslation(['game', 'shared']);
  const [confirmDelete, setConfirmDelete] = useState<Tool | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const world: TryItWorld = { snapshot: openWorld ?? sampleToolSnapshot, open: !!openWorld };

  const my: MyToolsProps | null = userTools ? { userTools, onSaveTool, onDeleteTool, appVersion, fileTransfer, singleRequest } : null;
  const fixedFunctions = fixed?.functions ?? [];
  // A fixed function's name is taken as a catalog name is: at save, import and copy.
  const reserved = fixedFunctions.map((fn) => fn.name);
  const mine = [...(my?.userTools ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const tools = [...catalogTools, ...mine];
  const rows: readonly OfferedFunction[] = [...fixedFunctions, ...tools];
  const selectedId = (rows.find((row) => row.id === view.selectedId) ?? rows[0])?.id;
  const selectedFixed = fixedFunctions.find((fn) => fn.id === selectedId);
  const selected = tools.find((t) => t.id === selectedId);
  const select = (selectedId: string | null) => onViewChange({ ...view, selectedId });

  // Named like the prompt panel's toggle: the full-screen shell hands focus back by this label.
  const fullscreenButton = onToggleFullscreen && !fullscreen && (
    <Tip tip={t(($) => $.game.toolsTab.viewFullScreen)}>
      <button type="button" aria-label={t(($) => $.game.toolsTab.viewFullScreen)} onClick={onToggleFullscreen} className={cn(iconButton, 'p-1.5')}>
        <Maximize2 className="h-4 w-4" />
      </button>
    </Tip>
  );

  const duplicate = (tool: Tool) => {
    if (!my) return;
    const copy = copyTool(tool, my.userTools, randomUUID(), reserved);
    if (!copy) return;
    my.onSaveTool(copy);
    onSetEnabled(copy.id, true);
    select(copy.id);
  };

  const exportPack = () => {
    if (!my) return;
    const contents = JSON.stringify(buildToolPack(my.userTools, my.appVersion), null, 2);
    const filename = 'tools.json';
    if (my.fileTransfer) my.fileTransfer.writeExportPack(contents, filename);
    else downloadBlob(new Blob([contents], { type: 'application/json' }), filename);
  };

  const importPackText = async (readText: () => Promise<string | null>) => {
    try {
      const text = await readText();
      if (text === null || !my) return;
      const { tools, warnings } = parseToolPack(text, { help: my.singleRequest });
      const plan = planToolImport(my.userTools, tools, randomUUID, reserved);
      plan.added.forEach(my.onSaveTool);
      for (const warning of warnings) toast.warn(warning);
      if (plan.skipped.length) toast.info(t(($) => $.game.toolsTab.alreadyInMyTools, { names: formatList(plan.skipped, 'unit') }));
      if (plan.added.length) toast.success(t(($) => $.game.toolsTab.imported, { count: plan.added.length }));
      if (plan.hasScript) toast.warn(t(($) => $.game.toolsTab.scriptToolWarning));
    } catch (error) {
      toastError(error, t(($) => $.game.toolsTab.importFailed));
    }
  };

  const importPack = (event: React.ChangeEvent<HTMLInputElement>) => importPackFile(event, importPackText);

  const requestImport = () => {
    if (my?.fileTransfer) void importPackText(my.fileTransfer.readImportPack);
    else fileRef.current?.click();
  };

  if (view.draft && my) {
    const { draft } = view;
    const saved = my.userTools.some((t) => t.id === draft.id);
    return (
      <ToolEditor
        draft={draft}
        onDraftChange={(next, keptHandlers = view.keptHandlers) => onViewChange({ ...view, draft: next, keptHandlers })}
        keptHandlers={view.keptHandlers}
        editTab={view.editTab}
        onEditTabChange={(editTab) => onViewChange({ ...view, editTab })}
        userTools={my.userTools}
        reservedNames={reserved}
        editing={saved}
        world={world}
        fullscreen={fullscreen}
        fullscreenButton={fullscreenButton}
        onCancel={() => onViewChange({ ...view, draft: null })}
        onSave={() => {
          my.onSaveTool(finishDraft(draft));
          if (!saved) onSetEnabled(draft.id, true);
          onViewChange({ ...view, selectedId: draft.id, draft: null });
        }}
      />
    );
  }

  const toolButton = (tool: OfferedFunction) => {
    const isSelected = tool.id === selectedId;
    const isEnabled = enabledTools[tool.id] === true;
    // The dot sits on the primary fill when selected, so it takes the foreground tone.
    const dotTone = isSelected
      ? (isEnabled ? 'bg-primary-foreground' : 'bg-primary-foreground/40')
      : (isEnabled ? 'bg-primary' : 'bg-muted-foreground/40');
    return (
      <CompactSelectionRow
        key={tool.id}
        selected={isSelected}
        showCheck={false}
        aria-pressed={undefined}
        aria-current={isSelected ? 'true' : undefined}
        onClick={() => select(tool.id)}
      >
        <span className="flex items-center gap-2">
          <span aria-hidden className={cn('h-2 w-2 flex-shrink-0 rounded-full', dotTone)} />
          <span className="font-mono truncate">{tool.name}</span>
        </span>
      </CompactSelectionRow>
    );
  };

  const builtInSelected = !!selected && isCatalogToolId(selected.id);

  /** The selected row's name, summary and switch. */
  const readHeader = (row: OfferedFunction, summary: string) => (
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <h3 className="text-label font-medium font-mono break-all">{row.name}</h3>
        <Meta as="p">{summary}</Meta>
      </div>
      <label className="flex items-center gap-2 text-label flex-shrink-0">
        <Checkbox
          checked={enabledTools[row.id] === true}
          onCheckedChange={(c) => onSetEnabled(row.id, c === true)}
        />
        {t(($) => $.game.toolsTab.enabled)}
      </label>
    </div>
  );

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-3">
      {my && <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" data-testid="tool-pack-input" onChange={importPack} />}
      {(presetSelector || fullscreenButton) && (
        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="flex-1 min-w-0">{presetSelector}</div>
          {fullscreenButton}
        </div>
      )}
      {toolsEnabled === false ? (
        <Hint role="note" className="flex-shrink-0">
          <Trans t={t} i18nKey={($) => $.game.toolsTab.toolsOffNote} components={{ bold: <strong /> }} />
        </Hint>
      ) : !toolsSupported && (
        <Hint role="note" className="flex-shrink-0">{unsupportedNote ?? t(($) => $.game.toolsTab.textEndpointNote)}</Hint>
      )}

      <div className="grid flex-1 min-h-0 gap-4 grid-rows-[minmax(0,10rem)_minmax(0,1fr)] sm:grid-rows-1 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
        <ScrollArea className="h-full min-h-0 rounded-md border">
          {/* The side padding is the Landing Pulse's room around the Share Tools row. */}
          <nav aria-label={t(($) => $.game.toolsTab.toolsNav)} className="px-3 py-2 flex flex-col gap-1">
            <Meta as="p" className="px-1 pt-1">{t(($) => $.game.toolsTab.builtIn)}</Meta>
            {fixedFunctions.map(toolButton)}
            {catalogTools.map(toolButton)}

            {my && (<>
            <div className="flex items-center justify-between gap-1 px-1 pt-3" {...targets?.shareTools}>
              <Meta as="p">{t(($) => $.game.toolsTab.myTools)}</Meta>
              <span className="flex items-center">
                <Tip tip={t(($) => $.game.toolsTab.importTools)}>
                  <button type="button" aria-label={t(($) => $.game.toolsTab.importTools)} className={iconButton} onClick={requestImport}>
                    <ActionIcon.import className="h-3.5 w-3.5" />
                  </button>
                </Tip>
                <Tip tip={t(($) => $.game.toolsTab.exportTools)}>
                  <button type="button" aria-label={t(($) => $.game.toolsTab.exportTools)} disabled={my.userTools.length === 0} className={iconButton} onClick={exportPack}>
                    <ActionIcon.export className="h-3.5 w-3.5" />
                  </button>
                </Tip>
              </span>
            </div>
            {mine.map(toolButton)}

            <button
              type="button"
              // eslint-disable-next-line no-restricted-syntax -- 'definition' is a tab id, not text
              onClick={() => onViewChange({ ...view, draft: blankTool(randomUUID(), my.singleRequest ? [] : undefined), editTab: 'definition', keptHandlers: {} })}
              className="flex items-center gap-1 rounded border border-dashed px-2 py-1.5 text-label text-muted-foreground hover:bg-muted hover:text-foreground"
              {...targets?.newTool}
            >
              <Plus className="h-4 w-4" />{t(($) => $.game.toolsTab.newTool)}
            </button>
            </>)}
          </nav>
        </ScrollArea>

        <ScrollArea className="h-full min-h-0 min-w-0">
          {selectedFixed && fixed && (
            <div className="flex flex-col gap-3 min-w-0 pr-3">
              {readHeader(selectedFixed, selectedFixed.summary)}
              <CallLimitField
                callLimit={selectedFixed.callLimit} defaultLimit={selectedFixed.defaultCallLimit} maxLimit={selectedFixed.maxCallLimit}
                onChange={(limit) => fixed.onCallLimitChange(selectedFixed.id, limit)}
              />
              <Hint className="whitespace-pre-wrap">{selectedFixed.description}</Hint>
              <ParamList params={selectedFixed.params} />
            </div>
          )}
          {selected && (
            <div className="flex flex-col gap-3 min-w-0 pr-3">
              {readHeader(selected, toolSummary(selected))}
              {my && <AvailabilityFields tool={selected} onChange={my.onSaveTool} offeredTo={!my.singleRequest} intents={my.singleRequest} />}
              <Hint className="whitespace-pre-wrap">{selected.description}</Hint>
              <ToolTryIt key={selected.id} tool={selected} world={world} />
            </div>
          )}
        </ScrollArea>
      </div>

      {/* Fixed: the actions keep their place whichever Tool is selected. */}
      {selected && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3 flex-shrink-0">
          {builtInSelected ? my && (
            <Button variant="outline" onClick={() => duplicate(selected)} disabled={!userCanStore(selected.handler)}>
              <Copy className="h-4 w-4 mr-1" />{t(($) => $.shared.buttons.duplicate)}
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => onViewChange({ ...view, draft: structuredClone(selected), editTab: 'definition', keptHandlers: {} })}>
                <Pencil className="h-4 w-4 mr-1" />{t(($) => $.game.toolsTab.edit)}
              </Button>
              <Button variant="outline" onClick={() => setConfirmDelete(selected)}>
                <Trash2 className="h-4 w-4 mr-1" />{t(($) => $.shared.buttons.delete)}
              </Button>
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title={t(($) => $.game.toolsTab.deleteToolTitle)}
        description={my?.singleRequest
          ? t(($) => $.game.toolsTab.deleteTool, { name: confirmDelete?.name ?? '' })
          : t(($) => $.game.toolsTab.deleteToolEveryPreset, { name: confirmDelete?.name ?? '' })}
        onConfirm={() => {
          if (!confirmDelete || !my) return;
          my.onDeleteTool(confirmDelete.id);
          setConfirmDelete(null);
          select(null);
        }}
      />
    </div>
  );
}
