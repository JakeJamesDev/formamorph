import { useCallback, useId, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Info, Plus, SquareFunction, Trash2 } from 'lucide-react';
import type { ScriptTiming, Stat, Tool, ToolHandler, ToolParam, ToolParamType, ToolScriptHandler, ToolScriptTiming } from '@/types';
import { StatCodeTemplateDialog } from './StatCodeTemplateDialog';
import { migrateStatCodeRoutes } from '@/lib/statCodeRoutes';
import type { CodeTraitPlace, SurfaceAnalysisOptions } from '@/lib/statCodeAnalysis';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PanelTabsList } from '@/components/ui/panel-tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { FieldError, Hint, Meta } from '@/components/ui/typography';
import { Section } from '@/components/SettingsRows';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { CodeArea } from '@/components/prompt/CodeArea';
import { HighlightedCode } from '@/components/prompt/HighlightedCode';
import PromptField from '@/components/prompt/PromptField';
import { plainVocabulary } from '@/lib/chipVocabulary';
import { cn } from '@/lib/utils';
import {
  draftProblems, finishDraft, hasDraftProblems, namedParams, renameParam, withHandlerKind,
  type DraftProblems, type KeptHandlers, type HandlerProblem, type ParamProblem,
} from '@/lib/tools/toolDraft';
import { infoWithAccess, type SurfaceEntry } from '@/lib/codeSurface';
import { toolScriptSurface } from '@/lib/tools/toolScriptSurface';
import { worldToolArgsNodes, worldToolSurface } from '@/lib/tools/worldToolSurface';
import { SCRIPT_TIMING_OF_TOOL, toolTimingOf } from '@/lib/tools/worldTools';
import { statBoxAnalysisOptions, type StatCodeNames } from '@/lib/statCodeBoxOptions';
import { statCodeNames } from '@/lib/statCodeTestRun';
import { useCodeCardNavigation } from '@/lib/codeCardNavigation';
import type { CodeWorldLookup } from '@/lib/codeWorldLookup';
import { settleCodeUseReveal, useCodeUseReveal } from '@/lib/codeUseReveal';
import { toolTemplateVocabulary } from '@/lib/tools/toolTemplateVocabulary';
import type { ValueLookup } from '@/lib/promptValues';
import { armsTrigger, toolNameProblemText } from '@/lib/tools/toolValidation';
import { toolEditTabLabel, type ToolEditTab } from './toolsView';
import { ToolTryIt, type TryItWorld } from './ToolTryIt';
import { useTryItPlacement } from './useTryItPlacement';
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { DEFAULT_REPLY } from '@/lib/tools/worldToolTurn';

type Change = (next: Tool) => void;

/** Where the edited Tool lives: the player's own list, or a world's (which may take a built-in name). */
export type ToolHome = 'user' | 'world';

/** Shown under a parameter's name. An unnamed one is left to the footer, so a new card shows no error. */
function paramProblemText(problem: ParamProblem): string | null {
  switch (problem) {
    case 'unnamed': return null;
    case 'repeated': return i18n.t(($) => $.game.toolEditor.paramNameRepeated);
    case 'noOptions': return i18n.t(($) => $.game.toolEditor.paramNoOptions);
  }
}

function handlerProblemText(problem: HandlerProblem): string {
  switch (problem) {
    case 'lookupParam': return i18n.t(($) => $.game.toolEditor.pickSearchParam);
  }
}

/** What a World Tool's script reads its names from, as a Script's box does: the open world's names and its cards. */
export interface WorldToolCode {
  names: StatCodeNames;
  /** A box's card lookup for the script timing it runs on. */
  lookup?: (timing: ScriptTiming) => CodeWorldLookup;
  /** What a template's placeholder slot picks from. */
  placeholderPlaces?: readonly CodeTraitPlace[];
}

/** The footer's fix for each parameter problem, by the parameter's 1-based position. */
function paramFix(problem: ParamProblem, position: number): string {
  switch (problem) {
    case 'unnamed': return i18n.t(($) => $.game.toolEditor.nameParam, { position });
    case 'repeated': return i18n.t(($) => $.game.toolEditor.renameParam, { position });
    case 'noOptions': return i18n.t(($) => $.game.toolEditor.addParamOptions, { position });
  }
}

/** Headings Add Outline writes into the description, which the AI reads. */
const OUTLINE = [fixedEnglish('Purpose:'), fixedEnglish('Use when:'), fixedEnglish('Input:'), fixedEnglish('Output:')];
const DESCRIPTION_VOCABULARY = plainVocabulary();

// eslint-disable-next-line no-restricted-syntax -- parameter type ids, not text
const PARAM_TYPES: readonly ToolParamType[] = ['string', 'number', 'boolean', 'enum'];

function paramTypeLabel(type: ToolParamType): string {
  switch (type) {
    case 'string': return i18n.t(($) => $.game.toolEditor.typeText);
    case 'number': return i18n.t(($) => $.game.toolEditor.typeNumber);
    case 'boolean': return i18n.t(($) => $.game.toolEditor.typeBoolean);
    case 'enum': return i18n.t(($) => $.game.toolEditor.typeEnum);
  }
}

type HandlerKind = ToolHandler['kind'];

// eslint-disable-next-line no-restricted-syntax -- handler kind ids, not text
const HANDLER_KINDS: readonly HandlerKind[] = ['lookup', 'template', 'script'];

function handlerKindLabel(kind: HandlerKind): string {
  switch (kind) {
    case 'lookup': return i18n.t(($) => $.game.toolEditor.handlerLookup);
    case 'template': return i18n.t(($) => $.game.toolEditor.handlerTemplate);
    case 'script': return i18n.t(($) => $.game.toolEditor.handlerScript);
  }
}

function handlerKindHelp(kind: HandlerKind): string {
  switch (kind) {
    case 'lookup': return i18n.t(($) => $.game.toolEditor.handlerLookupHelp);
    case 'template': return i18n.t(($) => $.game.toolEditor.handlerTemplateHelp);
    case 'script': return i18n.t(($) => $.game.toolEditor.handlerScriptHelp);
  }
}

/** The title of the section that holds a handler type's own fields. */
function handlerSettingsTitle(kind: HandlerKind): string {
  switch (kind) {
    case 'lookup': return i18n.t(($) => $.game.toolEditor.lookupSettingsTitle);
    case 'template': return i18n.t(($) => $.game.toolEditor.templateSettingsTitle);
    case 'script': return i18n.t(($) => $.game.toolEditor.scriptSettingsTitle);
  }
}

type LookupSource = Extract<ToolHandler, { kind: 'lookup' }>['source'];

/** The sources the Search menu offers. */
// eslint-disable-next-line no-restricted-syntax -- lookup source ids, not text
const LOOKUP_SOURCES: readonly LookupSource[] = ['entities', 'locations', 'dictionary'];

function lookupSourceLabel(source: LookupSource): string | null {
  switch (source) {
    case 'entities': return i18n.t(($) => $.game.toolEditor.sourceEntities);
    case 'locations': return i18n.t(($) => $.game.toolEditor.sourceLocations);
    case 'dictionary': return i18n.t(($) => $.game.toolEditor.sourceDictionary);
    default: return null;
  }
}

function lookupSourceMatches(source: LookupSource): string | null {
  switch (source) {
    case 'entities': return i18n.t(($) => $.game.toolEditor.sourceEntitiesMatches);
    case 'locations': return i18n.t(($) => $.game.toolEditor.sourceLocationsMatches);
    case 'dictionary': return i18n.t(($) => $.game.toolEditor.sourceDictionaryMatches);
    default: return null;
  }
}

/** Label, help, control, then the control's problem: the Design System's field help order. */
function Field({ id, label, hint, note, error, aside, children }: {
  id: string; label: string; hint?: string; note?: string | null; error?: string | null; aside?: ReactNode; children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {aside}
      </div>
      {hint && <Hint>{hint}</Hint>}
      {note && <Hint role="note">{note}</Hint>}
      {children}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}

/** A JSON text field colored as it is typed: a transparent textarea over the highlighted text. */
function JsonField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const text = 'px-3 py-2 font-mono text-label whitespace-pre-wrap break-words';
  return (
    <div className="relative rounded-md border border-input bg-background focus-within:ring-1 focus-within:ring-ring">
      <div aria-hidden>
        {/* The trailing newline keeps a last empty line as tall as the textarea's. */}
        {/* eslint-disable-next-line i18next/no-literal-string -- the field's own JSON, not text */}
        <HighlightedCode code={`${value}\n`} language="json" className={`${text} overflow-hidden`} />
      </div>
      <textarea
        id={id} value={value} spellCheck={false} onChange={(e) => onChange(e.target.value)}
        className={`${text} absolute inset-0 h-full w-full resize-none overflow-hidden bg-transparent text-transparent caret-foreground outline-none`}
      />
    </div>
  );
}

/** A tab body. */
interface TabProps { draft: Tool; onChange: Change; problems: DraftProblems }

function DefinitionTab({ draft, onChange, problems, home, nameNote }: TabProps & { home: ToolHome; nameNote?: string | null }) {
  const { t } = useTranslation('game');
  const id = useId();
  const missing = OUTLINE.filter((heading) => !draft.description.includes(heading));
  const addOutline = () => {
    const kept = draft.description.trimEnd();
    onChange({ ...draft, description: `${kept}${kept ? '\n' : ''}${missing.map((h) => `${h} `).join('\n')}` });
  };
  const nameError = draft.name && problems.name ? toolNameProblemText(problems.name, home === 'world') : null;
  return (
    <div className="flex flex-col gap-4">
      <Field
        id={`${id}-name`} label={t(($) => $.game.toolEditor.name)} hint={t(($) => $.game.toolEditor.nameHint)} error={nameError}
        note={nameError ? null : nameNote}
      >
        <Input
          id={`${id}-name`} value={draft.name} className="font-mono"
          aria-invalid={!!nameError} aria-describedby={nameError ? `${id}-name-error` : undefined}
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
        />
      </Field>
      <PromptField
        label={t(($) => $.game.toolEditor.description)} ariaLabel={t(($) => $.game.toolEditor.description)} vocabulary={DESCRIPTION_VOCABULARY}
        hint={t(($) => $.game.toolEditor.descriptionHint)}
        placeholder={t(($) => $.game.toolEditor.outlinePlaceholder)}
        labelAside={(
          <Button size="sm" variant="outline" disabled={missing.length === 0} onClick={addOutline}>{t(($) => $.game.toolEditor.addOutline)}</Button>
        )}
        value={draft.description} onChange={(description) => onChange({ ...draft, description })}
      />
    </div>
  );
}

function ParamCard({ draft, index, problem, onChange }: {
  draft: Tool; index: number; problem: ParamProblem | null; onChange: Change;
}) {
  const { t } = useTranslation('game');
  const id = useId();
  const param = draft.params[index];
  const set = (patch: Partial<ToolParam>) =>
    onChange({ ...draft, params: draft.params.map((p, i) => (i === index ? { ...p, ...patch } : p)) });
  const shownProblem = problem && paramProblemText(problem);
  return (
    <div role="group" aria-label={t(($) => $.game.toolEditor.parameterGroup, { position: index + 1 })} className="flex flex-col gap-3 rounded-md border p-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,10rem)]">
        <Field id={`${id}-name`} label={t(($) => $.game.toolEditor.name)} error={shownProblem}>
          <Input
            id={`${id}-name`} value={param.name} className="font-mono"
            aria-invalid={!!shownProblem} aria-describedby={shownProblem ? `${id}-name-error` : undefined}
            onChange={(e) => onChange(renameParam(draft, index, e.target.value))}
          />
        </Field>
        <Field id={`${id}-type`} label={t(($) => $.game.toolEditor.type)}>
          <Select value={param.type} onValueChange={(v) => set({ type: v as ToolParamType })}>
            <SelectTrigger id={`${id}-type`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {PARAM_TYPES.map((type) => <SelectItem key={type} value={type}>{paramTypeLabel(type)}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field id={`${id}-description`} label={t(($) => $.game.toolEditor.description)} hint={t(($) => $.game.toolEditor.paramDescriptionHint)}>
        <Input id={`${id}-description`} value={param.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      {param.type === 'enum' && (
        <Field id={`${id}-options`} label={t(($) => $.game.toolEditor.options)} hint={t(($) => $.game.toolEditor.optionsHint)}>
          <Input id={`${id}-options`} value={param.options.join(',')} onChange={(e) => set({ options: e.target.value.split(',') })} />
        </Field>
      )}
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-label">
          <Checkbox checked={param.required} onCheckedChange={(c) => set({ required: c === true })} />
          {t(($) => $.game.toolEditor.required)}
        </label>
        <Button
          size="sm" variant="ghost"
          onClick={() => onChange({ ...draft, params: draft.params.filter((_, i) => i !== index) })}
        >
          <Trash2 className="h-4 w-4 mr-1" />{t(($) => $.game.toolEditor.removeParameter)}
        </Button>
      </div>
    </div>
  );
}

function ParametersTab({ draft, onChange, problems }: TabProps) {
  const { t } = useTranslation('game');
  const add = () => onChange({
    ...draft, params: [...draft.params, { name: '', type: 'string', description: '', required: true, options: [] }],
  });
  return (
    <div className="flex flex-col gap-3">
      {draft.params.length === 0 && <Hint>{t(($) => $.game.toolEditor.noParameters)}</Hint>}
      {draft.params.map((_, i) => (
        // Parameters have no id of their own, and a rename must not remount the field being typed in.
        <ParamCard key={i} draft={draft} index={i} problem={problems.params[i]} onChange={onChange} />
      ))}
      <div>
        <Button size="sm" variant="outline" onClick={add}><Plus className="h-4 w-4 mr-1" />{t(($) => $.game.toolEditor.addParameter)}</Button>
      </div>
    </div>
  );
}

/** An ⓘ beside the Script label that opens the table of values a script can read. */
function ScriptReference({ globals }: { globals: readonly SurfaceEntry[] }) {
  const { t } = useTranslation('game');
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button" aria-label={t(($) => $.game.toolEditor.scriptReferenceTitle)}
          className="shrink-0 text-muted-foreground hover:text-foreground focus-visible:text-foreground outline-none"
        >
          <Info className="h-4 w-4" />
        </button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-[640px]">
        <DialogHeader className="shrink-0">
          <DialogTitle>{t(($) => $.game.toolEditor.scriptReferenceTitle)}</DialogTitle>
          <DialogDescription>{t(($) => $.game.toolEditor.scriptReferenceDescription)}</DialogDescription>
        </DialogHeader>
        <ScrollArea className="-mx-1 min-h-0 flex-1 px-1">
          <dl aria-label={t(($) => $.game.toolEditor.scriptReferenceList)} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 pr-1 text-label">
            {globals.map((entry) => (
              <div key={entry.name} className="contents">
                <dt className="font-mono">{entry.name}</dt>
                <dd className="min-w-0 text-muted-foreground">
                  <span className="font-mono break-words text-foreground/80">{entry.detail}</span> {infoWithAccess(entry)}
                </dd>
              </div>
            ))}
          </dl>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

// eslint-disable-next-line no-restricted-syntax -- timing ids, not text
const TIMING_CHOICES: readonly ToolScriptTiming[] = ['call', 'output', 'after'];

function timingLabel(timing: ToolScriptTiming): string {
  switch (timing) {
    case 'call': return i18n.t(($) => $.game.toolEditor.timingCall);
    case 'output': return i18n.t(($) => $.game.toolEditor.timingOutput);
    case 'after': return i18n.t(($) => $.game.toolEditor.timingAfter);
  }
}

function timingHelp(timing: ToolScriptTiming): string {
  switch (timing) {
    case 'call': return i18n.t(($) => $.game.toolEditor.timingCallHelp);
    case 'output': return i18n.t(($) => $.game.toolEditor.timingOutputHelp);
    case 'after': return i18n.t(($) => $.game.toolEditor.timingAfterHelp);
  }
}

/** A World Tool's Script timing, and the Reply and Stack Calls of a timing that arms a trigger. */
function TriggerFields({ handler, onChange }: { handler: ToolScriptHandler; onChange: (next: ToolScriptHandler) => void }) {
  const { t } = useTranslation('game');
  const id = useId();
  const timing = handler.timing ?? 'call';
  const setTiming = (next: ToolScriptTiming) => {
    const { reply, stack, ...rest } = handler;
    onChange(armsTrigger(next) ? { ...rest, timing: next, ...(reply ? { reply } : {}), ...(stack ? { stack } : {}) } : { ...rest, timing: next });
  };
  return (
    <>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-timing`}>{t(($) => $.game.toolEditor.timing)}</Label>
        <Hint id={`${id}-timing-help`}>{timingHelp(timing)}</Hint>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select value={timing} onValueChange={(v) => setTiming(v as ToolScriptTiming)}>
            <SelectTrigger id={`${id}-timing`} aria-describedby={`${id}-timing-help`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {TIMING_CHOICES.map((choice) => <SelectItem key={choice} value={choice}>{timingLabel(choice)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      {armsTrigger(timing) && (
        <>
          <Field id={`${id}-reply`} label={t(($) => $.game.toolEditor.reply)} hint={t(($) => $.game.toolEditor.replyHint, { reply: DEFAULT_REPLY })}>
            <Input id={`${id}-reply`} value={handler.reply ?? ''} onChange={(e) => onChange({ ...handler, reply: e.target.value })} />
          </Field>
          <div className="flex flex-col gap-1">
            <label className="flex items-center gap-2 text-label">
              <Checkbox
                checked={handler.stack === true} aria-describedby={`${id}-stack-help`}
                onCheckedChange={(c) => onChange({ ...handler, stack: c === true })}
              />
              {t(($) => $.game.toolEditor.stackCalls)}
            </label>
            <Hint id={`${id}-stack-help`}>{t(($) => $.game.toolEditor.stackCallsHint)}</Hint>
          </div>
        </>
      )}
    </>
  );
}

const NO_STATS: Stat[] = [];

/** The Script box's Templates button and menu: the World Tool templates for the Tool's timing. */
function WorldToolTemplates({ params, timing, worldCode, hasExistingCode, onInsert }: {
  params: readonly ToolParam[];
  timing: ToolScriptTiming;
  worldCode?: WorldToolCode;
  hasExistingCode: boolean;
  onInsert: (code: string, createdParams: ToolParam[]) => void;
}) {
  const { t } = useTranslation('game');
  const [open, setOpen] = useState(false);
  const names = worldCode?.names;
  return (
    <div>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <SquareFunction className="h-4 w-4 mr-1" />{t(($) => $.game.toolEditor.templates)}
      </Button>
      <StatCodeTemplateDialog
        open={open} onOpenChange={setOpen} kind="worldTool" timing={timing} params={params}
        stats={names?.codeNamedStats ?? NO_STATS} hasExistingCode={hasExistingCode}
        onInsert={(code, created) => onInsert(names ? migrateStatCodeRoutes(code, names.placeholders) : code, created)}
        placeholderPlaces={worldCode?.placeholderPlaces} traitPlaces={names?.traitPlaces} entities={names?.entities}
      />
    </div>
  );
}

/** A World Tool's Script box. Its script runs on the Scripts' sandbox, so the box reads that surface with `args`
 *  beside it. */
export function WorldToolCodeArea({ tool, worldCode, onChange, ariaLabel }: {
  tool: Tool;
  /** The open world's script names. Absent, the script completes against its surface alone. */
  worldCode?: WorldToolCode;
  onChange: (code: string) => void;
  /** Absent: the box's label. */
  ariaLabel?: string;
}) {
  const { t } = useTranslation('game');
  const { handler, params } = tool;
  const scriptTiming = toolTimingOf(tool);
  const worldAnalysis = useMemo((): SurfaceAnalysisOptions => {
    const worldSurface = worldToolSurface(params, scriptTiming);
    if (!worldCode) return { surface: worldSurface };
    return statBoxAnalysisOptions(worldCode.names, {
      selfName: '', surface: worldSurface, lookup: worldCode.lookup?.(SCRIPT_TIMING_OF_TOOL[scriptTiming]),
    });
  }, [params, scriptTiming, worldCode]);
  const argsMenu = useCallback(() => worldToolArgsNodes(params), [params]);
  const navigation = useCodeCardNavigation();
  const reveal = useCodeUseReveal(tool.id, null, 'tool');
  return (
    <CodeArea
      label={t(($) => $.game.toolEditor.script)} ariaLabel={ariaLabel ?? t(($) => $.game.toolEditor.script)} rows={10} surface={worldAnalysis.surface} variables={argsMenu}
      statNames={worldAnalysis.statNames}
      placeholders={worldAnalysis.placeholders}
      entities={worldAnalysis.entities}
      locations={worldAnalysis.locations}
      locationIds={worldAnalysis.locationIds}
      items={worldAnalysis.items}
      currencies={worldAnalysis.currencies}
      effects={worldAnalysis.effects}
      skills={worldAnalysis.skills}
      bodies={worldAnalysis.bodies}
      equipSlots={worldAnalysis.equipSlots}
      optionNames={worldAnalysis.optionNames}
      traits={worldCode?.names.traitPlaces}
      owner={null}
      lookup={worldAnalysis.lookup}
      navigation={navigation}
      revealLine={reveal?.line}
      onLineRevealed={() => { if (reveal) settleCodeUseReveal(reveal); }}
      info={<ScriptReference globals={worldAnalysis.surface.globals} />}
      value={handler.kind === 'script' ? handler.code : ''} onChange={onChange}
    />
  );
}

function HandlerTab({ draft, onChange, onKindChange, problems, chipReads, codeNames, home, worldCode }: TabProps & {
  onKindChange: (kind: ToolHandler['kind']) => void; home: ToolHome;
  /** The open world's script names. Absent, a World Tool's script completes against its surface alone. */
  worldCode?: WorldToolCode;
  /** The open world's names, which a user Tool's script completes against and its Variable menu lists. Null with
   *  only the sample world. */
  codeNames: StatCodeNames | null;
  /** The scene chips' values on the world Try It runs on, which Chip Options shows. */
  chipReads: ValueLookup;
}) {
  const { t } = useTranslation('game');
  const id = useId();
  const { handler, params } = draft;
  const named = namedParams(params);
  const matches = handler.kind === 'lookup' ? lookupSourceMatches(handler.source) : null;
  const handlerError = problems.handler && handlerProblemText(problems.handler);
  const vocabulary = useMemo(() => toolTemplateVocabulary(params), [params]);
  // A user Tool's script reads the same surface, without writes (Q24).
  const userAnalysis = useMemo((): SurfaceAnalysisOptions => {
    const surface = toolScriptSurface(params);
    return codeNames ? statBoxAnalysisOptions(codeNames, { selfName: '', surface }) : { surface };
  }, [params, codeNames]);
  const scriptTiming = toolTimingOf(draft);
  const argsMenu = useCallback(() => worldToolArgsNodes(params), [params]);
  const setHandler = (next: ToolHandler) => onChange({ ...draft, handler: next });
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-kind`}>{t(($) => $.game.toolEditor.handlerType)}</Label>
        <Hint id={`${id}-kind-help`}>{handlerKindHelp(handler.kind)}</Hint>
        {/* Half width, level with the lookup's Search column. */}
        <div className="grid gap-3 sm:grid-cols-2">
          <Select value={handler.kind} onValueChange={(v) => onKindChange(v as ToolHandler['kind'])}>
            <SelectTrigger id={`${id}-kind`} aria-describedby={`${id}-kind-help`}><SelectValue /></SelectTrigger>
            <SelectContent>
              {HANDLER_KINDS.map((k) => <SelectItem key={k} value={k}>{handlerKindLabel(k)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      <Field id={`${id}-empty`} label={t(($) => $.game.toolEditor.emptyResult)} hint={t(($) => $.game.toolEditor.emptyResultHint)}>
        <JsonField id={`${id}-empty`} value={draft.emptyResult} onChange={(emptyResult) => onChange({ ...draft, emptyResult })} />
      </Field>
      {/* Last, under a rule, since the type above swaps all of it. */}
      <Section title={handlerSettingsTitle(handler.kind)}>
      {handler.kind === 'lookup' && (
        <div className="flex flex-col gap-1">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id={`${id}-source`} label={t(($) => $.game.toolEditor.search)}>
              <Select value={handler.source} onValueChange={(v) => setHandler({ ...handler, source: v as LookupSource })}>
                <SelectTrigger id={`${id}-source`} aria-describedby={`${id}-matches`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LOOKUP_SOURCES.map((s) => <SelectItem key={s} value={s}>{lookupSourceLabel(s)}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field id={`${id}-param`} label={t(($) => $.game.toolEditor.byParameter)} error={handlerError}>
              <Select
                value={named.some((p) => p.name === handler.param) ? handler.param : undefined}
                onValueChange={(v) => setHandler({ ...handler, param: v })}
              >
                <SelectTrigger
                  id={`${id}-param`} aria-invalid={!!handlerError}
                  aria-describedby={handlerError ? `${id}-param-error` : undefined}
                >
                  <SelectValue placeholder={t(($) => $.game.toolEditor.pickParameter)} />
                </SelectTrigger>
                <SelectContent>
                  {named.length === 0 && <div className="px-2 py-1.5 text-meta text-muted-foreground">{t(($) => $.game.toolEditor.addParameterFirst)}</div>}
                  {named.map((p) => <SelectItem key={p.name} value={p.name}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            {handler.source !== 'dictionary' && handler.source !== 'memories' && (
              <Field id={`${id}-returns`} label={t(($) => $.game.toolEditor.returns)}>
                <Select value={handler.returns} onValueChange={(v) => setHandler({ ...handler, returns: v as typeof handler.returns })}>
                  <SelectTrigger id={`${id}-returns`}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="full">{t(($) => $.game.toolEditor.returnsFull)}</SelectItem>
                    <SelectItem value="summary">{t(($) => $.game.toolEditor.returnsSummary)}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            )}
          </div>
          {/* Under the whole row, so Search and By Parameter stay level. */}
          <Hint id={`${id}-matches`}>{matches}</Hint>
        </div>
      )}
      {handler.kind === 'template' && (
        <PromptField
          label={t(($) => $.game.toolEditor.template)} ariaLabel={t(($) => $.game.toolEditor.template)} vocabulary={vocabulary} chipReads={chipReads}
          hint={t(($) => $.game.toolEditor.templateHint)}
          value={handler.body} onChange={(body) => setHandler({ ...handler, body })}
        />
      )}
      {handler.kind === 'script' && home === 'world' && <TriggerFields handler={handler} onChange={setHandler} />}
      {handler.kind === 'script' && home === 'world' && (
        <WorldToolCodeArea tool={draft} worldCode={worldCode} onChange={(code) => setHandler({ ...handler, code })} />
      )}
      {handler.kind === 'script' && home === 'world' && (
        <WorldToolTemplates
          params={params} timing={scriptTiming} worldCode={worldCode} hasExistingCode={!!handler.code.trim()}
          // A new Parameter replaces the blank rows, which would otherwise block Save as unnamed.
          onInsert={(code, created) => onChange({
            ...draft,
            params: created.length ? [...draft.params.filter((p) => p.name.trim() || p.description), ...created] : draft.params,
            handler: { ...handler, code },
          })}
        />
      )}
      {handler.kind === 'script' && home !== 'world' && (
        <CodeArea
          label={t(($) => $.game.toolEditor.script)} ariaLabel={t(($) => $.game.toolEditor.script)} rows={10} surface={userAnalysis.surface} variables={argsMenu}
          statNames={userAnalysis.statNames}
          placeholders={userAnalysis.placeholders}
          entities={userAnalysis.entities}
          locations={userAnalysis.locations}
          locationIds={userAnalysis.locationIds}
          offWorld
          items={userAnalysis.items}
          currencies={userAnalysis.currencies}
          effects={userAnalysis.effects}
          skills={userAnalysis.skills}
          bodies={userAnalysis.bodies}
          equipSlots={userAnalysis.equipSlots}
          optionNames={userAnalysis.optionNames}
          traits={codeNames?.traitPlaces}
          owner={null}
          info={<ScriptReference globals={userAnalysis.surface.globals} />}
          value={handler.code} onChange={(code) => setHandler({ ...handler, code })}
        />
      )}
      </Section>
    </div>
  );
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** A fix with the tab that holds it, since the tab strip carries no problem marks. */
const fixOn = (tab: ToolEditTab, phrase: string) => i18n.t(($) => $.game.toolEditor.fixOnTab, { fix: phrase, tab: toolEditTabLabel(tab) });

/** The footer's sentence: one fix per problem, in tab order, or null when nothing blocks Save. */
function fixesToSave(draft: Tool, problems: DraftProblems): string | null {
  const fixes = [
    ...(problems.name ? [fixOn('definition', draft.name ? i18n.t(($) => $.game.toolEditor.renameTool) : i18n.t(($) => $.game.toolEditor.nameTool))] : []),
    ...problems.params.flatMap((p, i) => (p ? [fixOn('parameters', paramFix(p, i + 1))] : [])),
    ...(problems.handler ? [fixOn('handler', handlerProblemText(problems.handler))] : []),
  ];
  if (fixes.length === 0) return null;
  const [first, ...rest] = fixes;
  return i18n.t(($) => $.game.toolEditor.fixesToSave, { fixes: formatList([first, ...rest.map(lowerFirst)]) });
}

/**
 * Edit mode for a user Tool: Definition, Parameters and Handler on the World Editor's panel tab strip, Try It
 * beside them (a fourth tab when the editor is narrow), and Cancel and Save Tool below. The draft and the tab
 * live with the caller.
 */
export function ToolEditor({
  draft, onDraftChange, keptHandlers, editTab, onEditTabChange, userTools, reservedNames = [], editing, world, fullscreen, fullscreenButton,
  // eslint-disable-next-line no-restricted-syntax -- 'user' is a ToolHome id, not text
  onCancel, onSave, home = 'user', nameNote, worldCode, back,
}: {
  draft: Tool;
  /** Takes the new kept handlers too when a handler type switch changed them. */
  onDraftChange: (next: Tool, kept?: KeptHandlers) => void;
  keptHandlers: KeptHandlers;
  editTab: ToolEditTab;
  onEditTabChange: (tab: ToolEditTab) => void;
  /** The Tools of the draft's home, for the name check. */
  userTools: readonly Tool[];
  home?: ToolHome;
  /** Shown under a valid name, such as the Tool a World Tool replaces. */
  nameNote?: string | null;
  /** The open world's names for a World Tool's script. */
  worldCode?: WorldToolCode;
  /** A pushed detail's back arrow, left of the title. */
  back?: ReactNode;
  /** The caller's fixed function names, which the name check refuses as built-in. */
  reservedNames?: readonly string[];
  /** True when the draft edits a saved Tool, false for a new one. */
  editing: boolean;
  world: TryItWorld;
  /** Widens Try It to a third of the grid. */
  fullscreen: boolean;
  fullscreenButton: ReactNode;
  onCancel: () => void;
  onSave: () => void;
}) {
  const { t } = useTranslation(['game', 'shared']);
  const problems = draftProblems(draft, userTools, reservedNames, { world: home === 'world' });
  const blocked = hasDraftProblems(problems);
  const fixes = fixesToSave(draft, problems);
  const body = { draft, onChange: (next: Tool) => onDraftChange(next), problems };
  const switchKind = (kind: ToolHandler['kind']) => {
    const next = withHandlerKind(draft, kind, keptHandlers);
    onDraftChange(next.draft, next.kept);
  };
  // Autocomplete and the Variable menu list the open world's names, never the sample world's.
  const { snapshot, open } = world;
  const toolSnapshot = useMemo(() => snapshot(), [snapshot]);
  const codeNames = useMemo(() => (open && toolSnapshot.script.authored ? statCodeNames(toolSnapshot.script.authored) : null), [open, toolSnapshot]);

  const { gridRef, narrow, shownTab, tryItOpen, tabs } = useTryItPlacement(editTab, onEditTabChange);

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-3">
      <div className="flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex min-w-0 items-center gap-2">
          {back}
          <p className="text-label font-medium truncate">{editing ? t(($) => $.game.toolEditor.editToolTitle, { name: draft.name }) : t(($) => $.game.toolEditor.newToolTitle)}</p>
        </div>
        {fullscreenButton}
      </div>
      <Tabs
        ref={gridRef}
        data-testid="tool-editor-grid"
        surfaceTabs="settingsToolEdit"
        value={shownTab} onValueChange={(t) => onEditTabChange(t as ToolEditTab)}
        className={cn(
          'grid flex-1 min-h-0 grid-rows-1',
          narrow && 'grid-cols-1 gap-3',
          narrow && tryItOpen && 'grid-rows-[auto_minmax(0,1fr)]',
          !narrow && 'gap-4',
          !narrow && (fullscreen ? 'grid-cols-[minmax(0,2fr)_minmax(22rem,1fr)]' : 'grid-cols-[minmax(0,1fr)_minmax(0,22rem)]'),
        )}
      >
        <div className="flex flex-col min-h-0 gap-3">
          <PanelTabsList tabs={tabs} value={shownTab} stripLabel={t(($) => $.game.toolEditor.toolFields)} />
          <ScrollArea className={cn('flex-1 min-h-0', tryItOpen && 'hidden')}>
            <div className="pr-3 pb-1">
              <TabsContent value="definition" className="mt-0"><DefinitionTab {...body} home={home} nameNote={nameNote} /></TabsContent>
              <TabsContent value="parameters" className="mt-0"><ParametersTab {...body} /></TabsContent>
              <TabsContent value="handler" className="mt-0"><HandlerTab {...body} home={home} worldCode={worldCode} onKindChange={switchKind} chipReads={toolSnapshot.chips} codeNames={codeNames} /></TabsContent>
            </div>
          </ScrollArea>
        </div>
        {/* One Try It serves the column and the tab. It stays mounted while hidden, so its inputs and result stay. */}
        <TabsContent
          value="tryIt" forceMount hidden={narrow && !tryItOpen} role={narrow ? 'tabpanel' : 'presentation'} className="mt-0 min-h-0"
        >
          <ScrollArea className="h-full min-h-0 rounded-md border">
            <div className="p-3">
              {/* The draft as it would save, so a list option typed with spaces matches as it will in play. */}
              <ToolTryIt tool={finishDraft(draft)} world={world} />
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3 flex-shrink-0">
        {fixes && <Meta as="p" role="status" className="mr-auto">{fixes}</Meta>}
        <Button variant="outline" onClick={onCancel}>{t(($) => $.shared.buttons.cancel)}</Button>
        <Button disabled={blocked} onClick={onSave}>{t(($) => $.game.toolEditor.saveTool)}</Button>
      </div>
    </div>
  );
}
