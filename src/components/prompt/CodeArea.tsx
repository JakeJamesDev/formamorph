import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Columns2, Maximize2, Redo2, Square, Undo2, Braces, type LucideIcon } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tip } from '@/components/ui/tooltip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { TOOLBAR_BTN } from '@/components/prompt/toolbarStyles';
import { InsertMenuButton } from '@/components/prompt/InsertMenuButton';
import { VariableMenu } from '@/components/prompt/VariableMenu';
import { resolveLayout, usePromptSplitMode, useContainerWidth, MIN_PANE_WIDTH } from '@/lib/promptLayout';
import { useMorphFullscreen } from '@/lib/useMorphFullscreen';
import { FullscreenShell, FULLSCREEN_CORNER_CLEAR } from '@/components/FullscreenShell';
import { cn } from '@/lib/utils';
import { SLOT_SNIPPETS, snippetSelection, type InsertSelection, type InsertSnippet } from '@/lib/codeSnippets';
import { buildVariableTree, readOnlyTree, timingGlobalsOf, type VariableNode, type VariableTreeOwner } from '@/lib/statCodeVariableTree';
import type { CodeSurface } from '@/lib/codeSurface';
import type { CodeWorldLookup } from '@/lib/codeWorldLookup';
import type { CodeCardNavigation } from '@/lib/codeCardNavigation';
import type { CodeSession } from '@/components/prompt/codeSession';
import type { CodeEntityNames, CodePlaceholders, CodeTraitPlace, SurfaceAnalysisOptions } from '@/lib/statCodeAnalysis';

function InsertMenu({ items, label, Icon, onPick }: {
  items: readonly InsertSnippet[]; label: string; Icon: LucideIcon; onPick: (snippet: InsertSnippet) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild pressOpen>
        <InsertMenuButton label={label} Icon={Icon} />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-1" onOpenAutoFocus={(event) => event.preventDefault()}>
        <div className="flex flex-col">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              onMouseDown={(event) => { event.preventDefault(); setOpen(false); onPick(item); }}
              className="text-left rounded px-2 py-1.5 text-helper text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              {item.label}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

const NO_NAMES: readonly string[] = [];

/** The stat names `owner.stats` keys: the entity's, the Blueprint group's, none for a world stat's empty owner,
 *  and unknown where the owner carries no names. */
const ownerStatNamesOf = (owner: VariableTreeOwner | null | undefined): readonly string[] | undefined => {
  if (owner === undefined) return undefined;
  if (owner === null) return NO_NAMES;
  return (owner.kind === 'entity' ? owner.entity?.stats : owner.statNames) ?? undefined;
};

interface CodeAreaProps {
  value: string;
  onChange: (next: string) => void;
  ariaLabel: string;
  placeholder?: string;
  /** Shown at the start of the toolbar row, so a caption costs no extra line. */
  label?: ReactNode;
  /** An affordance beside the label, such as a `HintInfo`. */
  info?: ReactNode;
  /** Offer the `{{slot}}` menu. Template editing only. */
  slots?: boolean;
  /** What the code can reach: the Variable menu, completions and diagnostics all read it. */
  surface: CodeSurface;
  /** The world's stat names, which `stats` keys in every box: completed after `stats` and inside string
   *  literals, checked by name, and listed under the Variable menu's Stats group. */
  statNames?: readonly string[];
  /** What `owner` holds: gives the Variable menu an Owner group, and completion and checks the owner's stats.
   *  Null in a world stat's box, where `owner` is empty. Absent, `owner.stats` names are not checked. */
  owner?: VariableTreeOwner | null;
  /** The name of the stat the code belongs to, so a write to it through `owner.stats` (or `stats` in a world
   *  stat's box) reads as a write to `self`. */
  selfName?: string;
  /** The world's placeholders, completed after `placeholders` and checked by name. */
  placeholders?: CodePlaceholders;
  /** The world's own traits, completed after `traits`, checked by name, and listed in their groups by the Variable menu. */
  traits?: readonly CodeTraitPlace[];
  /** The world's entities and their trait names, completed after `entities` and `persona.traits` and checked by name. */
  entities?: readonly CodeEntityNames[];
  /** The world's location code names, completed after `locations` and suggested and listed by the Variable menu. */
  locations?: readonly string[];
  /** The ids a call takes in place of a location name. */
  locationIds?: readonly string[];
  /** The item, Effect or Skill that has the script. */
  selfEntry?: SurfaceAnalysisOptions['selfEntry'];
  /** The code runs outside the world these lists come from. */
  offWorld?: true;
  /** The World Option names, checked after `options`. */
  optionNames?: readonly string[];
  /** The names the world's Openings carry, checked after `opening.name`. */
  openingNames?: readonly string[];
  /** The world's items by code name, suggested and listed by the Variable menu. */
  items?: readonly { id: string; name: string }[];
  /** The world's Currencies by code name, suggested and listed by the Variable menu. */
  currencies?: readonly { id: string; name: string }[];
  /** The world's Effects by code name, suggested and listed by the Variable menu. */
  effects?: readonly { id: string; name: string }[];
  /** The world's Skills by code name, suggested and listed by the Variable menu. */
  skills?: readonly { id: string; name: string }[];
  /** The world's Bodies and Equipment Slots. */
  bodies?: readonly { id: string; name: string }[];
  equipSlots?: readonly { id: string; name: string }[];
  /** The Variable menu's tree where the surface has no stat maps, built on each open. Absent there, no menu. With stat
   *  maps, these groups come before the stat tree's. */
  variables?: () => readonly VariableNode[];
  /** What cards ask the world, bound to this box. Absent, cards show no World Details. */
  lookup?: CodeWorldLookup;
  /** Where a card's Open and Find All Uses go. Absent, cards show neither. */
  navigation?: CodeCardNavigation;
  /** A line (from 1) to put the caret on once the editor is ready. */
  revealLine?: number;
  /** Called once `revealLine` is shown. */
  onLineRevealed?: () => void;
  /** What the code produces. Given this, the field grows the Edit | Preview pair, which becomes a
   *  side-by-side split once full screen has the width for it. */
  preview?: ReactNode;
  className?: string;
  rows?: number;
  /** Focus the editor once it is ready, which can be after its chunk loads. */
  autoFocus?: boolean;
}

/** Toolbar + editor. Split out so the fullscreen overlay can mount a second copy against the same
 *  value without the outer component recursing into itself. */
function CodeAreaBody({
  value, onChange, ariaLabel, placeholder, label, info, slots, surface, preview, className, rows = 8, fullscreen,
  onToggleFullscreen, session, active, expose, variableTree, variables,
}: Omit<CodeAreaProps, 'statNames' | 'owner' | 'selfName' | 'placeholders' | 'traits' | 'entities' | 'lookup'> & {
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  /** The one editor both copies take turns hosting. Null until its chunk has loaded. */
  session: CodeSession | null;
  /** Whether this copy is the one holding the editor right now. */
  active: boolean;
  /** The inline copy reports its own field up, so full screen knows which box to grow out of. */
  expose?: (element: HTMLElement | null) => void;
  /** The Variable menu's tree, built from the names as they are now. */
  variableTree: () => readonly VariableNode[];
}) {
  const { t } = useTranslation('game');
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [measureRef, containerWidth] = useContainerWidth();
  const [splitMode, setSplitMode] = usePromptSplitMode();
  // Full screen measures the window it just took over, not the slot the field was opened from.
  const effectiveWidth = fullscreen ? (typeof window !== 'undefined' ? window.innerWidth - 48 : 0) : containerWidth;
  const showTabs = !!preview;
  const split = resolveLayout(splitMode, effectiveWidth, showTabs, fullscreen) === 'split';

  // The editor is moved rather than copied: two views would mean two histories, and the toggle would throw
  // one of them away every trip. Done from the ref callback as well as an effect, because the box it lives
  // in is remounted by things the effect can't see — switching to the Preview tab and back unmounts it.
  const attach = useCallback((element: HTMLElement | null) => {
    hostRef.current = element as HTMLDivElement | null;
    expose?.(element);
    if (element && session && active && session.dom.parentElement !== element) element.appendChild(session.dom);
  }, [session, active, expose]);

  useLayoutEffect(() => {
    if (!session || !active) return;
    const host = hostRef.current;
    if (host && session.dom.parentElement !== host) host.appendChild(session.dom);
    if (fullscreen) session.focus();
  }, [session, active, fullscreen]);

  const insert = (text: string, selection?: InsertSelection) => {
    if (session) { session.insert(text, selection); return; }
    // Fallback path: the chunk is still loading, so the plain textarea takes the insert itself.
    const area = hostRef.current?.querySelector('textarea');
    const start = area?.selectionStart ?? value.length;
    const end = area?.selectionEnd ?? value.length;
    onChange(value.slice(0, start) + text + value.slice(end));
  };
  const insertSnippet = (snippet: InsertSnippet) => insert(snippet.text, snippetSelection(snippet));

  const editSurface = (
    <div
      ref={attach}
      // A floor, not `min-h-0`: in a height-pinned pane the field is a flex child, and with the
      // on-screen keyboard eating most of `--app-h` a zero minimum lets it collapse to nothing.
      // Keeping a usable minimum makes the pane around it scroll instead.
      className={cn(
        'font-mono text-label flex flex-col flex-1 min-h-[6rem] overflow-hidden rounded-md border border-input bg-background',
        'focus-within:ring-1 focus-within:ring-ring',
      )}
      // The row count the field was asked for, as a floor rather than a height: a flex column would
      // otherwise squeeze the box below the size its caller sized it for.
      style={fullscreen ? undefined : { minHeight: `${rows * 1.5 + 1}rem` }}
    >
      {!session && active && (
        <Textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className="h-full w-full resize-none border-0 font-mono text-label focus-visible:ring-0"
        />
      )}
    </div>
  );
  const previewSurface = (
    <div className="h-full min-h-[6rem] overflow-auto rounded-md border border-input bg-muted/40 px-3 py-2">
      {preview}
    </div>
  );

  const canSplit = showTabs && fullscreen && effectiveWidth - 12 >= MIN_PANE_WIDTH * 2;

  return (
    <div ref={measureRef} className={cn('flex flex-col gap-1 min-h-0', className)}>
      {/* Same three-part chrome as PromptField: what you insert on the left, the field's own history and
          view controls on the right, one rule between them. */}
      <div className={cn('flex items-center gap-1 flex-shrink-0', fullscreen && FULLSCREEN_CORNER_CLEAR)}>
        <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          {label && <Label className="leading-none">{label}</Label>}
          {info}
          {slots && <InsertMenu items={SLOT_SNIPPETS} label={t(($) => $.game.promptEditor.toolbar.slot)} Icon={Braces} onPick={insertSnippet} />}
          {(surface.statMaps || variables) && (
            <VariableMenu build={variableTree} onPick={(field) => insert(field.insert, field.selection)} />
          )}
        </div>
        <div className="flex flex-shrink-0 items-center gap-1">
          <Tip tip={t(($) => $.game.promptEditor.toolbar.undo)}>
            <button
              type="button" className={TOOLBAR_BTN}
              disabled={!session?.canUndo()}
              onMouseDown={(event) => { event.preventDefault(); session?.undo(); }}
            >
              <Undo2 className="h-4 w-4" />
            </button>
          </Tip>
          <Tip tip={t(($) => $.game.promptEditor.toolbar.redo)}>
            <button
              type="button" className={TOOLBAR_BTN}
              disabled={!session?.canRedo()}
              onMouseDown={(event) => { event.preventDefault(); session?.redo(); }}
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </Tip>
          {(canSplit || !fullscreen) && <span className="mx-0.5 w-hairline self-stretch bg-border" />}
          {canSplit && (
            <Tip tip={split ? t(($) => $.game.promptEditor.toolbar.showOnePane) : t(($) => $.game.promptEditor.toolbar.showSideBySide)}>
              <button
                type="button"
                // eslint-disable-next-line no-restricted-syntax -- split mode ids, not text
                onMouseDown={(event) => { event.preventDefault(); setSplitMode(split ? 'tabs' : 'split'); }}
                className={TOOLBAR_BTN}
              >
                {split ? <Square className="h-4 w-4" /> : <Columns2 className="h-4 w-4" />}
              </button>
            </Tip>
          )}
          {!fullscreen && (
            <Tip tip={t(($) => $.game.promptEditor.toolbar.editFullScreen)}>
              <button
                type="button"
                data-edit-fullscreen=""
                className={TOOLBAR_BTN}
                onMouseDown={(event) => { event.preventDefault(); onToggleFullscreen(); }}
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </Tip>
          )}
        </div>
      </div>
      {!showTabs ? editSurface : split ? (
        <div className="flex-1 min-h-0 flex gap-3">
          <div className="flex-1 min-w-0 flex flex-col">{editSurface}</div>
          <div className="flex-1 min-w-0 flex flex-col">{previewSurface}</div>
        </div>
      ) : (
        // eslint-disable-next-line i18next/no-literal-string -- tab id, not text
        <Tabs defaultValue="edit" className="flex flex-col flex-1 min-h-0">
          <TabsList className="grid w-full grid-cols-2 flex-shrink-0">
            <TabsTrigger value="edit">{t(($) => $.game.promptEditor.toolbar.edit)}</TabsTrigger>
            <TabsTrigger value="preview">{t(($) => $.game.promptEditor.toolbar.preview)}</TabsTrigger>
          </TabsList>
          <TabsContent value="edit" className="mt-2 flex-1 min-h-0 data-[state=active]:flex flex-col">
            {editSurface}
          </TabsContent>
          <TabsContent value="preview" className="mt-2 flex-1 min-h-0 data-[state=active]:flex flex-col">
            {previewSurface}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

/**
 * A JavaScript editor with the affordances a bare textarea has none of: syntax coloring, bracket
 * matching, undo and redo that survive the programmatic writes a template insert makes, a full-screen
 * toggle, and menus that name the variables and slot forms the sandbox understands — none of which the
 * field itself could hint at.
 *
 * CodeMirror arrives on demand, so a session that never opens the world editor never fetches it; until it
 * loads the field is a plain textarea on the same value, which is editable rather than merely visible.
 *
 * Full screen raises an overlay holding only the editor, so it works the same whether the field sits on
 * a panel or inside a dialog — and a dialog's own buttons stay where they were rather than being grown
 * away from underneath the author.
 */
export function CodeArea(props: CodeAreaProps) {
  const sourceRef = useRef<HTMLElement | null>(null);
  const morph = useMorphFullscreen(sourceRef);
  const [session, setSession] = useState<CodeSession | null>(null);
  // The editor is created once and outlives every render, so what it calls back into has to be read at
  // call time rather than captured.
  const latest = useRef(props);
  latest.current = props;
  const latestMorph = useRef(morph);
  latestMorph.current = morph;
  const [, bump] = useState(0);
  const onUpdate = useCallback(() => bump((n) => n + 1), []);
  // Stable, so the field's ref callback isn't torn down and re-run on every render — which would detach and
  // re-append the editor underneath the caret.
  const holdSource = useCallback((element: HTMLElement | null) => {
    // A remount of the box behind the Preview tab reports null on the way out; the rect the morph grows from
    // is the inline field, so a transient null must not replace it.
    if (element) sourceRef.current = element;
  }, []);

  // A template has no world, so its tree types over each name.
  const variableTree = useCallback(() => {
    const { slots: template, statNames, owner, placeholders, traits, entities, locations, items, currencies, effects, skills, optionNames, surface, variables } = latest.current;
    if (!surface.statMaps) return variables?.() ?? [];
    // A box that gives a menu beside stat maps, such as a World Tool's arguments, lists it first.
    const tree = [
      ...variables?.() ?? [],
      ...buildVariableTree(
        template ? undefined : { statNames, placeholders, traits, entities, locations, items, currencies, effects, skills, optionNames }, owner, surface.selfIs ?? 'stat', timingGlobalsOf(surface),
      ),
    ];
    return surface.readOnly ? readOnlyTree(tree) : tree;
  }, []);

  // Texts the editor reported that the parent has not returned yet.
  const echoes = useRef<string[]>([]);
  const { ariaLabel, placeholder, slots } = props;
  useEffect(() => {
    let live = true;
    let created: CodeSession | null = null;
    void import('@/components/prompt/codeSession').then(({ createCodeSession }) => {
      if (!live) return;
      created = createCodeSession({
        doc: latest.current.value,
        ariaLabel,
        placeholder,
        slots,
        surface: latest.current.surface,
        statNames: latest.current.statNames,
        owner: latest.current.owner?.kind,
        ownerStatNames: ownerStatNamesOf(latest.current.owner),
        selfName: latest.current.selfName,
        placeholders: latest.current.placeholders,
        traits: latest.current.traits?.map((trait) => trait.name),
        entities: latest.current.entities,
        locations: latest.current.locations,
        locationIds: latest.current.locationIds,
        selfEntry: latest.current.selfEntry,
        offWorld: latest.current.offWorld,
        items: latest.current.items,
        currencies: latest.current.currencies,
        effects: latest.current.effects,
        skills: latest.current.skills,
        bodies: latest.current.bodies,
        equipSlots: latest.current.equipSlots,
        optionNames: latest.current.optionNames,
        openingNames: latest.current.openingNames,
        lookup: () => latest.current.lookup,
        navigation: () => {
          const navigation = latest.current.navigation;
          // Both lead into the World Editor behind the overlay.
          const leaveFullscreen = () => { if (latestMorph.current.mounted) latestMorph.current.close(); };
          return navigation && {
            open: (item) => { leaveFullscreen(); navigation.open(item); },
            goToUse: (use) => { leaveFullscreen(); navigation.goToUse(use); },
          };
        },
        onChange: (next) => { echoes.current.push(next); latest.current.onChange(next); },
        onUpdate,
      });
      setSession(created);
    }, (error: unknown) => {
      // The plain text field stays in place of the editor.
      console.warn('The code editor did not load:', error);
    });
    return () => { live = false; created?.destroy(); setSession(null); };
  }, [ariaLabel, placeholder, slots, onUpdate]);

  // The parent stays the single owner of the text: anything it writes is copied into the editor here.
  // A render that lags typing returns an older text of the editor's own; writing it would erase the newer keys.
  useEffect(() => {
    const at = echoes.current.indexOf(props.value);
    if (at >= 0) {
      const stale = at < echoes.current.length - 1;
      echoes.current = echoes.current.slice(at + 1);
      if (stale) return;
    } else {
      echoes.current = [];
    }
    session?.setValue(props.value);
  }, [session, props.value]);
  // A second gutter column is worth its width only where there is width to spare; inline, a problem is
  // read by hovering its squiggle.
  useEffect(() => { session?.setLintGutter(morph.mounted); }, [session, morph.mounted]);
  useEffect(() => { session?.setSurface(props.surface); }, [session, props.surface]);
  // Stats are renamed and added while a code field is open, so the completions follow the list.
  useEffect(() => { session?.setStatNames(props.statNames); }, [session, props.statNames]);
  const ownerKind = props.owner?.kind;
  const ownerStatNames = ownerStatNamesOf(props.owner);
  useEffect(() => { session?.setOwner(ownerKind, ownerStatNames); }, [session, ownerKind, ownerStatNames]);
  useEffect(() => { session?.setSelfName(props.selfName); }, [session, props.selfName]);
  useEffect(() => { session?.setPlaceholders(props.placeholders); }, [session, props.placeholders]);
  // The session completes and checks names; the groups are the Variable menu's alone.
  const traitNames = useMemo(() => props.traits?.map((trait) => trait.name), [props.traits]);
  useEffect(() => { session?.setTraits(traitNames); }, [session, traitNames]);
  useEffect(() => { session?.setEntities(props.entities); }, [session, props.entities]);
  useEffect(() => { session?.setLocations(props.locations); }, [session, props.locations]);
  const { locationIds, selfEntry, offWorld } = props;
  useEffect(() => { session?.setScope({ locationIds, selfEntry, offWorld }); }, [session, locationIds, selfEntry, offWorld]);
  const { items, currencies, effects, skills, bodies, equipSlots } = props;
  useEffect(() => {
    session?.setRecords({ items, currencies, effects, skills, bodies, equipSlots });
  }, [session, items, currencies, effects, skills, bodies, equipSlots]);
  useEffect(() => { session?.setOptionNames(props.optionNames); }, [session, props.optionNames]);
  useEffect(() => { session?.setOpeningNames(props.openingNames); }, [session, props.openingNames]);
  const { revealLine, autoFocus } = props;
  useEffect(() => {
    if (session && autoFocus) session.focus();
  }, [session, autoFocus]);
  useEffect(() => {
    if (!session || revealLine === undefined) return;
    session.revealLine(revealLine);
    latest.current.onLineRevealed?.();
  }, [session, revealLine]);

  return (
    <>
      <CodeAreaBody
        {...props}
        fullscreen={false}
        onToggleFullscreen={morph.toggle}
        session={session}
        active={!morph.contentInOverlay}
        expose={holdSource}
        variableTree={variableTree}
      />
      {/* No heading: the field's own caption rides in the toolbar and comes with it, so a header row
          would name the box twice and spend a row doing it. */}
      <FullscreenShell morph={morph} title={props.ariaLabel}>
        <CodeAreaBody
          {...props}
          className="flex-1 min-h-0"
          fullscreen
          onToggleFullscreen={morph.close}
          session={session}
          active={morph.contentInOverlay}
          variableTree={variableTree}
        />
      </FullscreenShell>
    </>
  );
}

export default CodeArea;
// scroll-guard: allow native-editor: caret, selection, and editing are bound to the scrolling element
