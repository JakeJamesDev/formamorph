import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import {
  COMMAND_PRIORITY_LOW, SELECTION_CHANGE_COMMAND,
  UNDO_COMMAND, REDO_COMMAND, CAN_UNDO_COMMAND, CAN_REDO_COMMAND, FORMAT_TEXT_COMMAND,
  type NodeKey, type TextFormatType,
} from 'lexical';
import { IS_APPLE, mergeRegister } from '@lexical/utils';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { PlainTextPlugin } from '@lexical/react/LexicalPlainTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { FieldHistoryPlugin } from './fieldHistory';
import { ValueSyncPlugin, EditablePlugin } from './ValueSyncPlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  Bold, Italic, Strikethrough, Highlighter, Heading1, Heading2, Heading3, Heading4,
  List, ListOrdered, ListChecks, Link2, Image, Table, SquareCode, Minus, Subscript, Superscript,
  Quote, Code, Undo2, Redo2, ChevronDown, Dices,
  Maximize2, Columns2, Square, Rows3,
} from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tip } from '@/components/ui/tooltip';
import { Label } from '@/components/ui/label';
import { Hint, Meta } from '@/components/ui/typography';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FullscreenShell, FULLSCREEN_CORNER_CLEAR } from '@/components/FullscreenShell';
import { useMorphFullscreen } from '@/lib/useMorphFullscreen';
import { useSettledDisabled } from './useSettledDisabled';
import { ReadOnlyNotice } from './ReadOnlyNotice';
import { CHIP_BASE } from '@/components/Chip';
import { MarkdownRenderer } from '@/components/game/MarkdownRenderer';
import { type HighlightColorKey, type MarkdownAction, HIGHLIGHT_COLORS } from '@/lib/markdownToolbar';
import { i18n } from '@/i18n/instance';
import { type PromptVariable } from '@/lib/promptVariables';
import { resolvePromptSegments } from '@/lib/promptTemplate';
import type { TokenValues } from '@/lib/promptValues';
import {
  tintValue, emptyMarker, stripTintSentinels, tintMarkStyle, emptyMarkStyle,
  TINT_MARK_CLASS, EMPTY_MARK_CLASS, emptyMarkLabel,
} from '@/lib/previewTint';
import { ChipVocabularyContext, promptVocabulary, type ChipVocabulary } from '@/lib/chipVocabulary';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/lib/useIsMobile';
import { resolveLayout, splitAvailable, usePromptSplitMode, useContainerWidth } from '@/lib/promptLayout';
import { VariableNode, ValueBoxNode, PromptDragContext } from './VariableNode';
import { OpenValuesPlugin } from './OpenValuesPlugin';
import { ValueEdgesPlugin } from './ValueEdgesPlugin';
import { OpenValueLayoutPlugin } from './OpenValueLayoutPlugin';
import { ActiveValuePlugin } from './ActiveValuePlugin';
import {
  ActiveValueContext, ChipReadsContext, EditValueContext, OpenValuesContext,
  type ActiveValueRelay, type EditValueRelay, type OpenValueView,
} from './openValueContext';
import { buildEditorState, $applyMarkdownAction } from './promptFieldState';
import { ChipTypeaheadPlugin } from './ChipTypeahead';
import { ChipInsertTargetPlugin, useChipInsertRegistration } from './ChipInsertTarget';
import { ChipDragPlugin } from './ChipDrag';
import { PromptTokenPastePlugin, RefusedChipPastePlugin } from './PromptTokenPastePlugin';
import { TOOLBAR_ARROW, TOOLBAR_BTN, TOOLBAR_MENU_ROW } from './toolbarStyles';
import {
  anchorAt, applyAnchor, captureAnchor, caretOffset, PROMPT_ANCHORS, REQUEST_ANCHORS, type ScrollAnchor,
} from './previewScrollSync';
import { fieldFrame } from '@/lib/historyField';

interface ToolbarItem {
  action: MarkdownAction;
  Icon: typeof Bold;
  title: string;
  /** A `flexible-marker-*` class, on the items whose icon alone can't say them apart. */
  swatch?: string;
  /** The letter Lexical's Ctrl/⌘ shortcut for this action uses. */
  shortcut?: 'B' | 'I';
}

/** A toolbar item whose title reads the catalog when a caller reads it. */
const toolbarItem = (action: MarkdownAction, Icon: typeof Bold, title: () => string, extra: Pick<ToolbarItem, 'swatch' | 'shortcut'> = {}): ToolbarItem => ({
  action, Icon, get title() { return title(); }, ...extra,
});

// Always visible: the formatting an author reaches for mid-sentence.
const markdownToolbar: ToolbarItem[] = [
  toolbarItem('bold', Bold, () => i18n.t(($) => $.game.promptEditor.markdown.bold), { shortcut: 'B' }),
  toolbarItem('italic', Italic, () => i18n.t(($) => $.game.promptEditor.markdown.italic), { shortcut: 'I' }),
  toolbarItem('strike', Strikethrough, () => i18n.t(($) => $.game.promptEditor.markdown.strikethrough)),
  toolbarItem('code', Code, () => i18n.t(($) => $.game.promptEditor.markdown.inlineCode)),
  toolbarItem('quote', Quote, () => i18n.t(($) => $.game.promptEditor.markdown.blockquote)),
];

/** The title of one colored highlighter. */
function highlightTitle(key: HighlightColorKey): string {
  switch (key) {
    case 'r': return i18n.t(($) => $.game.promptEditor.markdown.highlightRed);
    case 'o': return i18n.t(($) => $.game.promptEditor.markdown.highlightOrange);
    case 'y': return i18n.t(($) => $.game.promptEditor.markdown.highlightYellow);
    case 'g': return i18n.t(($) => $.game.promptEditor.markdown.highlightGreen);
    case 'c': return i18n.t(($) => $.game.promptEditor.markdown.highlightCyan);
    case 'b': return i18n.t(($) => $.game.promptEditor.markdown.highlightBlue);
    case 'p': return i18n.t(($) => $.game.promptEditor.markdown.highlightPurple);
    case 'q': return i18n.t(($) => $.game.promptEditor.markdown.highlightPink);
    case 'x': return i18n.t(($) => $.game.promptEditor.markdown.highlightGray);
  }
}

// Ten highlighters sharing one icon, told apart by the color they paint. The class each carries is the one
// the renderer puts on the mark, so a swatch is drawn by the same rule as the highlight it stands for.
const highlightItems: ToolbarItem[] = [
  toolbarItem('highlight', Highlighter, () => i18n.t(($) => $.game.promptEditor.markdown.highlight), { swatch: 'flexible-marker-default' }),
  ...HIGHLIGHT_COLORS.map(({ key, label }) => toolbarItem(
    // eslint-disable-next-line i18next/no-literal-string -- a markdown action id, not text
    `highlight:${key}`, Highlighter, () => highlightTitle(key), { swatch: `flexible-marker-${label.toLowerCase()}` },
  )),
];

/** Swatches show the color itself, not the wash it reads as behind text, so both alphas go to 1 locally. */
const OPAQUE_SWATCH = { '--md-hl-alpha': 1, '--md-hl-alpha-base': 1 } as CSSProperties;

// Everything else groups behind a split button: its face applies the last action picked from the group,
// its chevron opens the rest. Nine buttons of markdown on one row read as a wall; three do not.
const headingItems: ToolbarItem[] = [
  toolbarItem('h1', Heading1, () => i18n.t(($) => $.game.promptEditor.markdown.heading1)),
  toolbarItem('h2', Heading2, () => i18n.t(($) => $.game.promptEditor.markdown.heading2)),
  toolbarItem('h3', Heading3, () => i18n.t(($) => $.game.promptEditor.markdown.heading3)),
  toolbarItem('h4', Heading4, () => i18n.t(($) => $.game.promptEditor.markdown.heading4)),
];

const listItems: ToolbarItem[] = [
  toolbarItem('ul', List, () => i18n.t(($) => $.game.promptEditor.markdown.bulletList)),
  toolbarItem('ol', ListOrdered, () => i18n.t(($) => $.game.promptEditor.markdown.numberedList)),
  toolbarItem('task', ListChecks, () => i18n.t(($) => $.game.promptEditor.markdown.taskList)),
];

const insertItems: ToolbarItem[] = [
  toolbarItem('link', Link2, () => i18n.t(($) => $.game.promptEditor.markdown.link)),
  toolbarItem('image', Image, () => i18n.t(($) => $.game.promptEditor.markdown.image)),
  toolbarItem('table', Table, () => i18n.t(($) => $.game.promptEditor.markdown.table)),
  toolbarItem('codeblock', SquareCode, () => i18n.t(($) => $.game.promptEditor.markdown.codeBlock)),
  toolbarItem('rule', Minus, () => i18n.t(($) => $.game.promptEditor.markdown.horizontalRule)),
  toolbarItem('sub', Subscript, () => i18n.t(($) => $.game.promptEditor.markdown.subscript)),
  toolbarItem('sup', Superscript, () => i18n.t(($) => $.game.promptEditor.markdown.superscript)),
];



/** Undo/redo for the editor, on every prompt field rather than only the markdown ones — the keyboard
 *  shortcuts always worked, but a field with no buttons gives no sign that they would. History lives in
 *  Lexical's HistoryPlugin; this mirrors its can-undo/redo so the buttons disable when there is nothing to do. */
function HistoryButtons({ disabled }: { disabled: boolean }) {
  const { t } = useTranslation('game');
  const [editor] = useLexicalComposerContext();
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  useEffect(() => mergeRegister(
    editor.registerCommand(CAN_UNDO_COMMAND, (v: boolean) => { setCanUndo(v); return false; }, COMMAND_PRIORITY_LOW),
    editor.registerCommand(CAN_REDO_COMMAND, (v: boolean) => { setCanRedo(v); return false; }, COMMAND_PRIORITY_LOW),
  ), [editor]);

  // Pressing the button must not take focus off the editor: the selection goes with it, and Lexical then
  // has no range to restore the undone state into — the command runs and nothing visibly changes.
  const run = (command: typeof UNDO_COMMAND) => (event: ReactMouseEvent) => {
    event.preventDefault();
    editor.dispatchCommand(command, undefined);
    editor.focus();
  };

  return (
    <>
      <Tip tip={t(($) => $.game.promptEditor.toolbar.undo)}>
        <button
          type="button" className={TOOLBAR_BTN}
          disabled={disabled || !canUndo}
          onMouseDown={run(UNDO_COMMAND)}
        >
          <Undo2 className="h-4 w-4" />
        </button>
      </Tip>
      <Tip tip={t(($) => $.game.promptEditor.toolbar.redo)}>
        <button
          type="button" className={TOOLBAR_BTN}
          disabled={disabled || !canRedo}
          onMouseDown={run(REDO_COMMAND)}
        >
          <Redo2 className="h-4 w-4" />
        </button>
      </Tip>
    </>
  );
}

/**
 * One item's glyph. A swatch rides at the foot of the icon rather than beside it, so a colored item is the
 * same 16px box as an uncolored one and the toolbar row keeps one height.
 */
function ItemGlyph({ item }: { item: ToolbarItem }) {
  if (!item.swatch) return <item.Icon className="h-4 w-4" />;
  return (
    <span className="relative block h-4 w-4">
      <item.Icon className="h-4 w-4" />
      <span
        aria-hidden
        style={OPAQUE_SWATCH}
        className={cn('absolute inset-x-0 bottom-0 h-[3px] flexible-marker', item.swatch)}
      />
    </span>
  );
}

/**
 * A group of related actions as one control: the face applies whichever the author picked last, the
 * chevron beside it opens the rest. The two halves highlight separately and carry a divider, since one
 * hover state across both reads as a single button that then does two different things.
 *
 * Presses prevent their mousedown default so focus — and with it the selection the transform needs —
 * never leaves the editor. The chevron leaves *opening* to the trigger's own click handler: toggling on
 * mousedown as well made the menu open on press and close again on release, which on a touch screen is
 * a menu that only exists while a finger is held down.
 */
function SplitButton({ items, label, disabled, apply }: {
  items: ToolbarItem[]; label: string; disabled: boolean; apply: (action: MarkdownAction) => void;
}) {
  const [current, setCurrent] = useState(items[0]);
  const [open, setOpen] = useState(false);
  const { title } = current;

  const press = (item: ToolbarItem) => (event: ReactMouseEvent) => {
    event.preventDefault();
    setCurrent(item);
    setOpen(false);
    apply(item.action);
  };

  return (
    <span className="flex items-center">
      <Tip tip={title}>
        <button
          type="button" disabled={disabled}
          onMouseDown={press(current)}
          className={cn(TOOLBAR_BTN, 'rounded-r-none pr-1')}
        >
          <ItemGlyph item={current} />
        </button>
      </Tip>
      <span className="h-4 w-hairline bg-border" aria-hidden />
      <Popover open={open} onOpenChange={setOpen}>
        {/* Two triggers on one button: the tip wraps the popover's trigger, which passes both sets of
            props down through its own `asChild`. */}
        <Tip tip={label}>
          <PopoverTrigger asChild pressOpen>
            <button
              type="button" disabled={disabled}
              onMouseDown={(event) => event.preventDefault()}
              className={cn(TOOLBAR_BTN, TOOLBAR_ARROW)}
            >
              <ChevronDown className="h-3 w-3" />
            </button>
          </PopoverTrigger>
        </Tip>
        <PopoverContent
          align="start" className="w-auto p-1"
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <div className="flex flex-col">
            {items.map((item) => (
              <button
                key={item.action} type="button" onMouseDown={press(item)}
                className={TOOLBAR_MENU_ROW}
              >
                <ItemGlyph item={item} />
                {item.title}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </span>
  );
}

const shortcutFormats: Partial<Record<TextFormatType, MarkdownAction>> = { bold: 'bold', italic: 'italic' };

/** Markdown formatting toolbar. Reads the editor as a flat string, applies the pure transform, rebuilds,
 *  then restores the selection the transform asked for. Editing the tree directly (rather than routing
 *  through `onChange`) keeps ValueSyncPlugin's external-value path — and its scroll reset — out of it. */
function MarkdownToolbar({ parse, disabled }: { parse: ChipVocabulary['parse']; disabled: boolean }) {
  const { t } = useTranslation('game');
  const [editor] = useLexicalComposerContext();

  const apply = (action: MarkdownAction) => {
    editor.update(() => $applyMarkdownAction(parse, action));
    editor.focus();
  };

  // Lexical turns Ctrl/⌘+B and +I into FORMAT_TEXT_COMMAND, which PlainTextPlugin leaves unhandled.
  useEffect(() => editor.registerCommand(FORMAT_TEXT_COMMAND, (format: TextFormatType) => {
    const action = shortcutFormats[format];
    if (disabled || !action) return false;
    editor.update(() => $applyMarkdownAction(parse, action));
    return true;
  }, COMMAND_PRIORITY_LOW), [editor, parse, disabled]);

  return (
    <div className="flex flex-wrap items-center gap-1">
      {markdownToolbar.map(({ action, Icon, title, shortcut }) => (
        <Tip
          key={action}
          tip={!shortcut ? title : IS_APPLE
            ? t(($) => $.game.promptEditor.markdown.shortcutApple, { title, letter: shortcut })
            : t(($) => $.game.promptEditor.markdown.shortcutOther, { title, letter: shortcut })}
        >
          <button
            type="button" disabled={disabled}
            aria-label={title}
            // eslint-disable-next-line no-restricted-syntax -- key names the aria-keyshortcuts syntax defines, not text
            aria-keyshortcuts={shortcut && `${IS_APPLE ? 'Meta' : 'Control'}+${shortcut}`}
            onMouseDown={(event) => { event.preventDefault(); apply(action); }}
            className={TOOLBAR_BTN}
          >
            <Icon className="h-4 w-4" />
          </button>
        </Tip>
      ))}
      <SplitButton items={highlightItems} label={t(($) => $.game.promptEditor.markdown.highlightColor)} disabled={disabled} apply={apply} />
      <SplitButton items={headingItems} label={t(($) => $.game.promptEditor.markdown.headingLevel)} disabled={disabled} apply={apply} />
      <SplitButton items={listItems} label={t(($) => $.game.promptEditor.markdown.listType)} disabled={disabled} apply={apply} />
      <SplitButton items={insertItems} label={t(($) => $.game.promptEditor.markdown.insert)} disabled={disabled} apply={apply} />
    </div>
  );
}

// --- plugins ---

/**
 * Keeps the preview on the line being written. Every selection change (and the edit that follows it) reports
 * the caret, and the field scrolls the other pane to match — so with both panes on screen the resolved text
 * beside the cursor is the text the cursor is in, rather than whatever happens to be mid-view.
 *
 * Only reports while the editor holds focus: once the reader is scrolling instead of typing, the centre-based
 * sync should own the panes again, and a stale caret would keep yanking them back.
 */
function CaretFollowPlugin({ onCaret }: { onCaret: () => void }) {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    const report = () => { if (editor.getRootElement()?.contains(document.activeElement)) onCaret(); };
    return mergeRegister(
      editor.registerUpdateListener(report),
      editor.registerCommand(SELECTION_CHANGE_COMMAND, () => { report(); return false; }, COMMAND_PRIORITY_LOW),
    );
  }, [editor, onCaret]);
  return null;
}

/** Toolbar of colored variable chips. Interactive (Edit tab): clicking inserts a fresh chip at the
 *  caret. Non-interactive (Preview tab): the same chips persist as a color key — which also keeps the
 *  row from reflowing when the tab switches. */
function VariableToolbar({ vocab, interactive }: {
  vocab: ChipVocabulary;
  interactive: boolean;
}) {
  const { t } = useTranslation('game');
  const items = vocab.toolbar?.() ?? vocab.palette();
  const { insert, startDrag } = useChipInsertRegistration(vocab);
  if (!items.length) return null;

  return (
    // Narrow: one row that scrolls sideways rather than three that stack — the palette is reference
    // material while reading a prompt, and three rows of it cost more screen than the editor can spare.
    // `min-w-0` lets the strip size to its parent rather than to its chips; both halves of that need it,
    // since a flex item stuck at content width has nothing to scroll within and nothing to wrap into.
    // Insertable tokens, not this field's contents — see the palette bar for why the find bar skips them.
    <div data-editor-find-skip className="flex items-center gap-1 min-w-0 overflow-x-auto sm:flex-wrap sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]{display:none}">
      <Meta className="mr-1 flex-shrink-0">{t(($) => $.game.promptEditor.markdown.insertLabel)}</Meta>
      {items.map((v) => (
        // Nothing to add while inert: the tip said the label the chip is already showing.
        <Tip key={v.token} tip={interactive ? t(($) => $.game.promptEditor.markdown.insertChip, { label: v.label }) : undefined} labelsChild={false}>
          <button
            type="button"
            disabled={!interactive}
            draggable={interactive}
            onDragStart={interactive ? (event) => startDrag(event, v.token) : undefined}
            onClick={interactive ? () => insert(v.token) : undefined}
            className={cn(CHIP_BASE, 'border flex-shrink-0', interactive ? 'cursor-pointer hover:brightness-95' : 'cursor-default')}
            style={{ backgroundColor: v.color, color: '#000' }}
          >
            {v.label}
          </button>
        </Tip>
      ))}
    </div>
  );
}

// --- editor + field ---

const NO_OPEN_VALUES: Record<string, OpenValueView> = {};

type FieldTab = 'edit' | 'values' | 'preview';

const EDITOR_CLASS =
  'h-full min-h-[160px] w-full overflow-auto rounded-md border border-input bg-background px-3 py-2 ' +
  'text-label outline-none whitespace-pre-wrap';

const DISABLED_EDITOR_CLASS = 'cursor-default bg-muted text-muted-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

const EMPTY_CLASS = 'pointer-events-none absolute left-3 top-2 text-helper text-muted-foreground';

/** The editor as one card's body in the whole request: the card is its frame, and the request scrolls. */
const PART_EDITOR_CLASS = 'min-h-[150px] w-full rounded-b-lg px-3 py-2 text-label outline-none whitespace-pre-wrap';

/** A field that can show the whole request it is sent in. */
export interface WholeRequest {
  on: boolean;
  onToggle: () => void;
  /** Redraws the Placeholders of every part. Absent when there are none. */
  onReroll?: () => void;
  /** The request around this field. `editor` is the live editor for its own part, absent in the Preview. */
  draw: (part: { editor?: ReactNode; showEditor: () => void }) => ReactNode;
}

/** The substituted prompt, with each variable's value lightly tinted its accent color (matching the
 *  chip and the Insert key) so it's obvious which text came from which variable. */
function PreviewPane({ value, previewValues, vocab, scrollRef, onScroll }: {
  value: string;
  previewValues: TokenValues;
  vocab: ChipVocabulary;
  scrollRef?: React.Ref<HTMLDivElement>;
  onScroll?: React.UIEventHandler<HTMLDivElement>;
}) {
  return (
    <div ref={scrollRef} onScroll={onScroll} data-testid="prompt-preview" className="h-full min-h-[160px] overflow-auto rounded-md border border-input bg-muted/40 px-3 py-2 text-label whitespace-pre-wrap">
      {resolvePromptSegments(vocab.parse(value), previewValues).map(({ segment: seg, text: rendered }, i) => {
        if (seg.type === 'text') return <span key={i}>{seg.value}</span>;
        const color = vocab.color(seg.token);
        // A chip with nothing to show — an absent value, or an affixed placement whose whole phrase drops
        // out — leaves a marker rather than vanishing, so an empty resolution reads differently from a
        // placeholder the author never inserted. The model still receives nothing.
        if (rendered === '') {
          return (
            <mark
              key={i}
              role="img"
              aria-label={emptyMarkLabel()}
              className={EMPTY_MARK_CLASS}
              style={emptyMarkStyle(color)}
              data-tint=""
            />
          );
        }
        return (
          <mark key={i} className={TINT_MARK_CLASS} style={tintMarkStyle(color)} data-tint="">
            {rendered}
          </mark>
        );
      })}
    </div>
  );
}

/** Preview for a markdown field: resolve each chip to its value, then render the result the way the game
 *  will — with each value tinted its chip's color, the same as the plain pane. The renderer takes a string,
 *  so each value carries its color through the parse as sentinel characters and comes back out as a mark
 *  (see previewTint). Author text and values are scrubbed first, so neither can forge a pairing. */
function MarkdownPreviewPane({ value, previewValues, vocab, renderer: Renderer, scrollRef, onScroll }: {
  value: string;
  previewValues?: TokenValues;
  vocab: ChipVocabulary;
  renderer?: ComponentType<{ text: string }>;
  scrollRef?: React.Ref<HTMLDivElement>;
  onScroll?: React.UIEventHandler<HTMLDivElement>;
}) {
  const resolved = resolvePromptSegments(vocab.parse(value), previewValues ?? {})
    .map(({ segment: seg, text: rendered }) => {
      if (seg.type === 'text') return stripTintSentinels(seg.value);
      const color = vocab.color(seg.token);
      return rendered === '' ? emptyMarker(color) : tintValue(stripTintSentinels(rendered), color);
    })
    .join('');
  return (
    <div ref={scrollRef} onScroll={onScroll} data-testid="prompt-preview" className="h-full min-h-[160px] overflow-auto rounded-md border border-input bg-muted/40 px-3 py-2 text-label">
      {Renderer ? <Renderer text={resolved} /> : <MarkdownRenderer text={resolved} tinted />}
    </div>
  );
}

/**
 * Chip-based prompt editor: variable tokens render as draggable/removable chips, a colored toolbar
 * inserts more, and (when `previewValues` is supplied — i.e. a game is active) a Preview tab swaps each
 * chip for its live value. The composer wraps both tabs so the Insert toolbar persists across them —
 * interactive in Edit, a static color key in Preview. Storage stays the same token-string.
 *
 * With `markdown`, it also gains a formatting toolbar and its Preview renders markdown instead of tinting
 * chips — for author-facing prose fields (world description, readme) that the player reads as markdown.
 */
const PromptField = ({ value, onChange, variables = [], vocabulary, previewValues, chipReads, openValues, onReroll, insertOwnerId, markdown = false, markdownPreview, resizable = false, placeholder, className, readOnly: readOnlyProp = false, disabledReason, ariaLabel, sampleData = false, onRequestEdit, readOnlyReason, onRequestFullscreen, fullscreen: fullscreenProp, insertTrigger, label, info, labelAside, leading, hint, tourAnchor, historyField, notice, wholeRequest, children }: {
  value: string;
  onChange: (v: string) => void;
  /** Prompt-variable palette (used when no explicit `vocabulary` is given — the default prompt family). */
  variables?: PromptVariable[];
  /** Override the token family (e.g. world placeholders). Defaults to the prompt vocabulary from `variables`. */
  vocabulary?: ChipVocabulary;
  previewValues?: TokenValues;
  /** What a chip's Chip Options reads, for a field that has no Preview to take `previewValues` from. */
  chipReads?: TokenValues;
  /** Token → the value each chip opens on. Given with `previewValues`, the field offers a Values tab that
   *  shows every chip open on its value. */
  openValues?: Record<string, OpenValueView>;
  /** Draw the chips in this field again. Given one, the chrome offers a Reroll button while the text holds
   *  a chip — placeholder fields pass it, prompt fields have nothing to redraw. */
  onReroll?: () => void;
  /** The placeholder whose own values this field edits, told to the shared palette so it can leave out
   *  anything that would loop back here. */
  insertOwnerId?: string;
  /** The field's caption. Given one, the field owns it: a plain field puts it on the button row, and a
   *  markdown field keeps it on its own line and puts the formatting buttons on the button row instead —
   *  either way one row shorter than a caption stacked above the chrome. */
  label?: ReactNode;
  /** Sits right after the caption (a `HintInfo`, say). Needs `label`. */
  info?: ReactNode;
  /** Rendered at the end of the caption's row (an AI generate/undo toolbar, say). Needs `label`. */
  labelAside?: ReactNode;
  /** Controls at the start of the toolbar row, left of the chips. */
  leading?: ReactNode;
  /** One line under the caption saying what the field does. Above the editor, so the reader meets it before
   *  the control, per the Design System's field help order. */
  hint?: ReactNode;
  /** Prose field: adds a markdown formatting toolbar and renders the Preview as markdown. */
  markdown?: boolean;
  /** Replaces the markdown Preview's renderer, for a field with no `previewValues`. Mounts each time the pane opens. */
  markdownPreview?: ComponentType<{ text: string }>;
  /** Let the author drag the field taller/shorter. Only for fields in a content-height container (the
   *  world editor's scroll panes) — in a height-pinned pane the dragged box would just overflow its slot. */
  resizable?: boolean;
  /** Empty-field hint. */
  placeholder?: string;
  className?: string;
  readOnly?: boolean;
  /** Why a blank field can't be used yet. Given one, the field is muted and read-only with this as its placeholder
   *  and description. A field in use keeps taking input until focus leaves it. */
  disabledReason?: string;
  /** Badge the Preview when some of it is stand-in content. `true` uses the default wording; a string names
   *  what is real and what isn't, for a pane that mixes the two. */
  sampleData?: boolean | string;
  /** Offered alongside the read-only notice: what to do about it (duplicate the preset and edit the copy). */
  onRequestEdit?: () => void;
  /** What is read-only, named in the notice (e.g. a built-in preset's name). */
  readOnlyReason?: string;
  /**
   * Hand fullscreen to the caller. Given this, the field stops rendering its own overlay and just reports
   * the request — which is how a prompts panel gets its rail into the full screen alongside the editor,
   * since the rail lives a level above this component and could never be pulled down into its overlay.
   * Call sites with no chrome of their own (world editor, dictionary entries) omit it and keep the
   * self-managed overlay.
   */
  onRequestFullscreen?: () => void;
  /** Whether the caller's overlay is open — only read when `onRequestFullscreen` is given. */
  fullscreen?: boolean;
  /** Names the editor for a screen reader. Lexical renders a `div`, so a `<label htmlFor>` cannot reach it. */
  ariaLabel?: string;
  /**
   * Switches the field to the shared-palette insert model: its own Insert row is dropped, typing this
   * character opens the insert menu at the caret, and the field claims the panel's palette while focused.
   * Placeholder fields pass `{`; prompt fields omit it and keep their per-field row.
   */
  insertTrigger?: string;
  /** The Authoring Tour step that points at this field, set on the field's own wrapper. */
  tourAnchor?: string;
  /** The World Editor field identity, set on the field's own wrapper (see `historyField`). */
  historyField?: string;
  /** A line below the editor, inside this field's composer. It takes its height from the bottom of the editor,
   *  so nothing above moves when it shows. */
  notice?: ReactNode;
  /** Adds the Show Whole Request button (see `WholeRequest`). */
  wholeRequest?: WholeRequest;
  /** Extra Lexical plugins, rendered inside this field's composer while it is editable. */
  children?: ReactNode;
}) => {
  const { t } = useTranslation('game');
  const vocab = useMemo(() => vocabulary ?? promptVocabulary(variables), [vocabulary, variables]);
  const dragKey = useRef<string | null>(null);
  const [tab, setTab] = useState<FieldTab>('edit');
  // A markdown field always has something to preview (the rendered prose); a plain chip field only earns
  // the toggle once there are values to swap in.
  const whole = !!wholeRequest?.on;
  const showTabs = markdown || !!previewValues || whole;
  // ...but with no chip in the text the preview is character-identical to the editor, so Preview disables.
  // Disabled rather than hidden: the tab strip taking height away exactly as the author inserts their
  // first chip is a reflow around the caret, worse than the strip idling.
  const hasChips = useMemo(() => vocab.parse(value).some((seg) => seg.type === 'variable'), [vocab, value]);
  // The whole request has filled parts of its own to preview.
  const previewEnabled = markdown || hasChips || whole;
  // Values opens the chips in place, so it needs chips to open whatever the field's kind.
  const valuesOffered = showTabs && !!previewValues && !!openValues;
  const valuesEnabled = valuesOffered && hasChips;
  // The whole request shows values the field's own text may not name.
  const redraw = whole ? wholeRequest.onReroll : hasChips ? onReroll : undefined;
  // The value can change under an open tab (a preset switch, a find-bar replace). If that disables the tab,
  // land back on Edit — a disabled tab must not stay the active one.
  useEffect(() => {
    if ((tab === 'preview' && !previewEnabled) || (tab === 'values' && !valuesEnabled)) setTab('edit');
  }, [previewEnabled, valuesEnabled, tab]);
  const valuesOpen = tab === 'values' && valuesEnabled;
  // Radix hands back a plain string; every trigger here carries a FieldTab value.
  const selectTab = (next: string) => setTab(next as FieldTab);

  // "Edit Value" in a chip's flyout: the tab switches here, and the chip's own value answers once it opens.
  // Only the Edit tab offers it, where every chip is a closed pill of the field's own. On the Values tab the
  // field's chips are open and carry no flyout, and the only chips left with one sit inside an open value,
  // where the item would point at a value that never opens. The tab closing drops a pending ask with it.
  const [askedChip, setAskedChip] = useState<NodeKey | null>(null);
  const settleEditValue = useCallback(() => setAskedChip(null), []);
  const editValue = useMemo<EditValueRelay>(() => ({
    ask: valuesEnabled && !valuesOpen && !readOnlyProp ? (chip) => { setTab('values'); setAskedChip(chip); } : null,
    asked: askedChip,
    settle: settleEditValue,
  }), [valuesEnabled, valuesOpen, readOnlyProp, askedChip, settleEditValue]);
  useEffect(() => { if (!valuesOpen) setAskedChip(null); }, [valuesOpen]);

  // Which open value shows its active header: the one whose header was pressed last, until a caret decides
  // for itself. Held here so one field never shows two.
  const [pressedValue, setPressedValue] = useState<NodeKey | null>(null);
  const clearPressedValue = useCallback(() => setPressedValue(null), []);
  const activeValue = useMemo<ActiveValueRelay>(
    () => ({ pressed: pressedValue, press: setPressedValue, clear: clearPressedValue }),
    [pressedValue, clearPressedValue],
  );
  useEffect(() => { if (!valuesOpen) setPressedValue(null); }, [valuesOpen]);

  // Layout: the field measures itself rather than asking the device, so a shrunken desktop window falls
  // back to tabs and mobile never reaches the split threshold — no breakpoint to keep in sync.
  const [measureRef, containerWidth] = useContainerWidth();
  const [splitMode, setSplitMode] = usePromptSplitMode();
  // Fullscreen is either ours or the caller's; `hostedFullscreen` means the caller renders the overlay.
  const hostedFullscreen = !!onRequestFullscreen;
  // The field hands its body to the overlay rather than leaving a copy behind, so the morph measures this
  // wrapper on the way in and remembers it for the way back.
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const morph = useMorphFullscreen(bodyRef);
  // `contentInOverlay`, not `mounted`: closing is the overlay fading out in place, so the body has to be
  // back in its docked slot — under the fading panel — from the first frame of the close.
  const fullscreen = hostedFullscreen ? !!fullscreenProp : morph.contentInOverlay;
  const disabled = useSettledDisabled(disabledReason !== undefined, fullscreen || morph.mounted, bodyRef);
  const readOnly = readOnlyProp || disabled;
  const reasonId = useId();
  // The field's height, held open while its body is away in the overlay. Without it the panel this sits in
  // gets shorter by exactly one editor, and the browser clamps its scroll to the new bottom — so opening
  // full screen jumped the page behind it, and closing jumped it back.
  const [heldHeight, setHeldHeight] = useState<number | null>(null);
  const toggleFullscreen = () => {
    if (onRequestFullscreen) return onRequestFullscreen();
    // `offsetHeight`, not the bounding rect: the rect is in *painted* pixels, so under a page zoom or any
    // ancestor scale it comes back already multiplied. Feeding that number back as a CSS height gets it
    // scaled a second time and the spacer lands short — which is the panel shrinking, and the scroll
    // jumping, all over again.
    if (!morph.mounted) setHeldHeight(bodyRef.current?.offsetHeight ?? null);
    morph.toggle();
  };
  const isMobile = useIsMobile();
  // Fullscreen measures the viewport, not the inline slot it was opened from.
  const effectiveWidth = fullscreen ? (typeof window !== 'undefined' ? window.innerWidth - 48 : 0) : containerWidth;
  const layout = resolveLayout(splitMode, effectiveWidth, showTabs, fullscreen);
  // A split with Preview disabled would show two identical panes, so it waits for a chip too.
  const split = layout === 'split' && previewEnabled;
  // Scroll containers for each tab (only one is mounted at a time). ContentEditable forwards its ref to
  // the editable <div>, which is the Edit-mode scroller (overflow-auto via EDITOR_CLASS).
  const editScrollRef = useRef<HTMLDivElement | null>(null);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  // The canonical scroll position, held as a height-independent anchor we own — so it maps between the two
  // panes and, crucially, toggling re-applies this exact value instead of re-reading the browser's rounded
  // scrollTop. That removes the round-trip that caused peek-drift; only genuine user scrolling refreshes it.
  const proxyAnchor = useRef<ScrollAnchor | null>(null);
  // True while we're programmatically scrolling, so our own scroll events don't clobber the proxy.
  const applying = useRef(false);

  const anchors = whole ? REQUEST_ANCHORS : PROMPT_ANCHORS;

  // Scroll the preview to wherever the caret is. Shares the `applying` gate with the scroll sync, so the
  // preview's resulting scroll event is never mistaken for the reader scrolling it themselves.
  const followCaret = useCallback(() => {
    const edit = editScrollRef.current;
    const target = previewScrollRef.current;
    if (!split || !edit || !target) return;
    const offset = caretOffset(edit);
    if (offset === null) return;
    const anchor = anchorAt(edit, anchors.edit, offset);
    proxyAnchor.current = anchor;
    applying.current = true;
    applyAnchor(target, anchors.preview, anchor);
    releaseApplying();
  }, [split, anchors]);

  // Re-open the gate once the scroll event our own `applyAnchor` provoked has been and gone. rAF alone
  // would strand it: a hidden or non-compositing tab stops firing frames, and a gate that never re-opens
  // kills scroll sync for the rest of the session. The timer is the one that always arrives.
  const releaseApplying = () => {
    const open = () => { applying.current = false; };
    requestAnimationFrame(open);
    setTimeout(open, 50);
  };

  // A real user scroll on the visible pane refreshes the proxy from that pane (currentTarget is the
  // scroller). Our own apply-driven scrolls are gated out via `applying`.
  //
  // With both panes on screen the same proxy drives the other pane live: the anchor was always a
  // pane-independent position, so keeping two panes together is the same mapping a tab switch made once.
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (applying.current) return;
    const from: keyof typeof PROMPT_ANCHORS = e.currentTarget === editScrollRef.current ? 'edit' : 'preview';
    const anchor = captureAnchor(e.currentTarget, anchors[from]);
    proxyAnchor.current = anchor;
    if (!split || !anchor) return;
    const target = from === 'edit' ? previewScrollRef.current : editScrollRef.current;
    if (!target) return;
    applying.current = true;
    applyAnchor(target, from === 'edit' ? anchors.preview : anchors.edit, anchor);
    releaseApplying();
  };

  // On an external value change (Reset / template swap), snap both panes back to the top — the browser keeps
  // the old scrollTop when the content is replaced, so a reset would otherwise leave you mid-prompt. rAF so it
  // lands after the editor rebuild's layout. `applying` gates out the resulting scroll event.
  const resetScroll = () => {
    proxyAnchor.current = null;
    applying.current = true;
    requestAnimationFrame(() => {
      if (editScrollRef.current) editScrollRef.current.scrollTop = 0;
      if (previewScrollRef.current) previewScrollRef.current.scrollTop = 0;
      releaseApplying();
    });
  };

  useLayoutEffect(() => {
    const anchor = proxyAnchor.current;
    if (!anchor) return;
    // Edit's chips are Lexical decorators whose content portals in a frame or two after mount, growing the
    // pane. Re-apply the proxy each frame until scrollHeight settles so the final apply measures the
    // finished layout; suppress our own scroll events throughout so the proxy stays exact.
    applying.current = true;
    let raf = 0;
    let prevHeight = -1;
    let tries = 0;
    const run = () => {
      const el = tab === 'preview' ? previewScrollRef.current : editScrollRef.current;
      if (!el) { applying.current = false; return; }
      applyAnchor(el, tab === 'preview' ? anchors.preview : anchors.edit, anchor);
      if (el.scrollHeight !== prevHeight && tries < 10) {
        prevHeight = el.scrollHeight;
        tries++;
        raf = requestAnimationFrame(run);
      } else {
        // Re-enable capture one frame later, once the final programmatic scroll event has flushed
        // (scroll events fire before the next rAF, so it's already been gated out by then).
        raf = requestAnimationFrame(() => { applying.current = false; });
      }
    };
    raf = requestAnimationFrame(run);
    return () => { cancelAnimationFrame(raf); applying.current = false; };
    // The button changes `anchors` too, but it clears the anchor first.
  }, [tab, anchors]);
  // The two layouts share no anchor, so each starts at its own top.
  const toggleWholeRequest = () => {
    proxyAnchor.current = null;
    wholeRequest?.onToggle();
  };
  // Capture `value` at mount; live edits flow through ValueSyncPlugin, external resets through it too.
  const initialConfig = useMemo(
    () => ({
      namespace: 'PromptField',
      nodes: [VariableNode, ValueBoxNode],
      onError: (error: Error) => { throw error; },
      editable: !readOnly,
      editorState: () => buildEditorState(value, vocab.parse),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: only the mount-time value seeds the editor
    [],
  );

  // The resize grabber goes on whichever element outlives a tab switch — the Tabs root, or this surface when
  // there are no tabs. Putting it on the editor itself would lose the dragged height every toggle (Radix
  // unmounts the inactive pane) and would size Edit without Preview. `h-full` panes then fill the new height.
  // `flex-none` is what makes the drag take: as a flex-1 item, flex owns the main size and the height a
  // resize writes is ignored. Unset, it sizes to content (floored at min-h) exactly as before.
  // A dragged height only makes sense inline: fullscreen owns its own height.
  const resizeClass = resizable && !fullscreen && 'flex-none resize-y overflow-hidden min-h-[160px]';
  // The whole request has no content height to size from, so a docked one takes a fixed, draggable height.
  const wholeClass = whole && !fullscreen && ['h-[32rem] flex-none', resizable && 'resize-y overflow-hidden'];
  const editorSurface = (
    <div
      className={cn('relative flex-1 min-h-0', !showTabs && resizeClass)}
      // On mobile the inline field is ~225px tall against a prompt many screens long, so tapping into it
      // opens the full screen instead. Deliberately a tap and not a focus event: focus also arrives when a
      // closing dialog hands it back, and reacting to that re-opened the full screen the player had just
      // left — with the keyboard, over and over. A restored focus never comes with a click.
      onClick={isMobile && !fullscreen && !disabled ? toggleFullscreen : undefined}
    >
      <PlainTextPlugin
        contentEditable={
          <ContentEditable
            ref={whole ? undefined : editScrollRef}
            onScroll={whole ? undefined : handleScroll}
            className={cn(whole ? PART_EDITOR_CLASS : EDITOR_CLASS, disabled && DISABLED_EDITOR_CLASS)}
            aria-label={ariaLabel}
            aria-describedby={disabled ? reasonId : undefined}
            tabIndex={disabled ? 0 : undefined}
          />
        }
        placeholder={disabled ? null : <div className={EMPTY_CLASS}>{placeholder ?? t(($) => $.game.promptEditor.field.emptyPrompt)}</div>}
        ErrorBoundary={LexicalErrorBoundary}
      />
      {/* Outside Lexical's placeholder, which whitespace hides. */}
      {disabled && <div id={reasonId} className={EMPTY_CLASS}>{disabledReason}</div>}
    </div>
  );

  // Where a click on the field's own text in the Preview goes: its tab, or the editor beside it.
  const showEditor = () => {
    if (split) bodyRef.current?.querySelector<HTMLElement>('[contenteditable="true"]')?.focus();
    else setTab('edit');
  };
  /** One pane of the whole request, which scrolls its cards. */
  const requestPane = (scrollRef: React.RefObject<HTMLDivElement | null>, editor?: ReactNode) => (
    <ScrollArea className="flex-1 min-h-0" viewportRef={scrollRef} viewportProps={{ onScroll: handleScroll }}>
      {wholeRequest!.draw({ editor, showEditor })}
    </ScrollArea>
  );
  const editPane = whole ? requestPane(editScrollRef, editorSurface) : editorSurface;

  const previewSurface = (
    <div className="relative flex flex-1 min-h-0 flex-col">
      {whole ? requestPane(previewScrollRef) : markdown ? (
        <MarkdownPreviewPane value={value} previewValues={previewValues} vocab={vocab} renderer={markdownPreview} scrollRef={previewScrollRef} onScroll={handleScroll} />
      ) : (
        <PreviewPane value={value} previewValues={previewValues ?? {}} vocab={vocab} scrollRef={previewScrollRef} onScroll={handleScroll} />
      )}
      {/* Stand-in content, not this player's world — say so on the pane rather than in a tooltip nobody opens. */}
      {sampleData && (
        <span
          // The whole request's first header sits in the top corner.
          className={cn('pointer-events-none absolute right-2 rounded bg-background/90 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground ring-1 ring-border', whole ? 'bottom-2' : 'top-2')}
        >
          {typeof sampleData === 'string' ? sampleData : t(($) => $.game.promptEditor.field.sampleData)}
        </span>
      )}
    </div>
  );

  // Swipe between panes when they can't sit side by side and the screen is the whole surface — the
  // mobile expression of the split, landing on the same content position via the shared anchor. With
  // Preview disabled the tab bar shows instead: dots would offer a position the gesture can't reach.
  const swipeable = isMobile && fullscreen && !split && showTabs && previewEnabled;
  const swipeOrder: FieldTab[] = valuesEnabled ? ['edit', 'values', 'preview'] : ['edit', 'preview'];
  const touchX = useRef<number | null>(null);
  const swipeHandlers = swipeable ? {
    onTouchStart: (e: React.TouchEvent) => { touchX.current = e.touches[0].clientX; },
    onTouchEnd: (e: React.TouchEvent) => {
      if (touchX.current === null) return;
      const dx = e.changedTouches[0].clientX - touchX.current;
      touchX.current = null;
      if (Math.abs(dx) < 60) return;
      const at = swipeOrder.indexOf(tab);
      const next = swipeOrder[Math.min(swipeOrder.length - 1, Math.max(0, at + (dx < 0 ? 1 : -1)))];
      if (next !== tab) setTab(next);
    },
  } : {};

  // Nothing to type into: read-only, or the preview pane is the one showing.
  const previewOnly = !split && showTabs && tab === 'preview';
  const editingDisabled = readOnly || previewOnly;

  const caption = info
    ? <span className="flex items-center gap-1.5"><Label className="leading-none">{label}</Label>{info}</span>
    : <Label className="leading-none">{label}</Label>;

  const canSplit = showTabs && splitAvailable(effectiveWidth, fullscreen);
  // Only in its own window does the field reach the top edge, under the shell's corner button.
  const cornerClear = fullscreen && !hostedFullscreen && FULLSCREEN_CORNER_CLEAR;
  // What renders above the chrome; see `body`.
  const chromeOnTop = !(readOnly && readOnlyReason) && !(markdown && (label || hint));

  const chrome = (
    // The chip palette is many chips wide and wraps; it must be allowed to shrink (`min-w-0`) or its
    // intrinsic width shoves the buttons off the side of a mobile screen instead of wrapping.
    <div className={cn('flex items-center gap-1 flex-shrink-0', chromeOnTop && cornerClear)}>
      <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        {leading}
        {label && !markdown && caption}
        {/* Markdown actions address the field's flat text, which a caret inside an open value is not in. */}
        {markdown && <MarkdownToolbar parse={vocab.parse} disabled={editingDisabled || valuesOpen} />}
        {/* With a shared palette the per-field row would repeat the same chips above every field on the
            panel — the whole reason the palette was hoisted out. A family with a toolbar of its own keeps
            it: those chips are in no shared palette. */}
        {(!insertTrigger || vocab.toolbar) && <VariableToolbar vocab={vocab} interactive={!editingDisabled} />}
      </div>
      <div className="flex flex-shrink-0 items-center gap-1">
        {/* Contributed buttons (an AI generate, say) lead, divided from the field's own history the same
            way history is divided from the view controls — three groups, two rules. */}
        {label && !markdown && labelAside && (
          <>
            {labelAside}
            <span className="mx-0.5 w-hairline self-stretch bg-border" />
          </>
        )}
        {/* Redrawing is its own group, left of history: it changes what the Preview shows, never the text,
            so it has no place among the edits undo walks back through. Only offered while there is a value
            to redraw. */}
        {redraw && (
          <>
            <Tip tip={t(($) => $.game.promptEditor.field.reroll)}>
              <button type="button" className={TOOLBAR_BTN} onClick={redraw}>
                <Dices className="h-4 w-4" />
              </button>
            </Tip>
            <span className="mx-0.5 w-hairline self-stretch bg-border" />
          </>
        )}
        {/* A disabled field can still take back the clear that disabled it. */}
        <HistoryButtons disabled={readOnlyProp || previewOnly} />
        {(!!wholeRequest || canSplit || !fullscreen) && <span className="mx-0.5 w-hairline self-stretch bg-border" />}
        {wholeRequest && (
          <Tip tip={t(($) => $.game.promptEditor.toolbar.showWholeRequest)}>
            <button
              type="button"
              aria-pressed={wholeRequest.on}
              onClick={toggleWholeRequest}
              className={cn(TOOLBAR_BTN, 'aria-pressed:bg-accent aria-pressed:text-foreground')}
            >
              <Rows3 className="h-4 w-4" />
            </button>
          </Tip>
        )}
        {canSplit && (
          <Tip tip={split ? t(($) => $.game.promptEditor.toolbar.showOnePane) : t(($) => $.game.promptEditor.toolbar.showSideBySide)}>
            <button
              type="button"
              disabled={!previewEnabled}
              // eslint-disable-next-line no-restricted-syntax -- split mode ids, not text
              onClick={() => setSplitMode(split ? 'tabs' : 'split')}
              className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
            >
              {split ? <Square className="h-4 w-4" /> : <Columns2 className="h-4 w-4" />}
            </button>
          </Tip>
        )}
        {/* The fullscreen shell hands focus back to the button that carries the data attribute. */}
        {!fullscreen && (
          <Tip tip={t(($) => $.game.promptEditor.toolbar.editFullScreen)}>
            <button
              type="button"
              data-edit-fullscreen=""
              disabled={disabled}
              onClick={toggleFullscreen}
              className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </Tip>
        )}
      </div>
    </div>
  );

  const panes = split ? (
    <div className={cn('flex flex-1 min-h-0 gap-3', wholeClass)}>
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Values takes Edit's seat beside the Preview. */}
        {valuesOffered && (
          <Tabs value={valuesOpen ? 'values' : 'edit'} onValueChange={selectTab} className="mb-2 flex-shrink-0">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="edit">{t(($) => $.game.promptEditor.toolbar.edit)}</TabsTrigger>
              <TabsTrigger value="values" disabled={!valuesEnabled}>{t(($) => $.game.promptEditor.toolbar.values)}</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        {editPane}
      </div>
      <div className="flex-1 min-w-0 flex flex-col">{previewSurface}</div>
    </div>
  ) : showTabs ? (
    <Tabs value={tab} onValueChange={selectTab} className={cn('flex flex-col flex-1 min-h-0', resizeClass, wholeClass)}>
      {swipeable ? (
        // Dots, not tab buttons: the gesture is the control, and a full-width tab bar on mobile spends
        // height the editor just got back.
        <div className="flex justify-center gap-1.5 py-1 flex-shrink-0" aria-hidden>
          {swipeOrder.map((id) => (
            <span key={id} data-swipe-dot className={cn('h-1.5 w-1.5 rounded-full', tab === id ? 'bg-primary' : 'bg-muted-foreground/40')} />
          ))}
        </div>
      ) : (
        <TabsList className={cn('grid w-full flex-shrink-0', valuesOffered ? 'grid-cols-3' : 'grid-cols-2')}>
          <TabsTrigger value="edit">{t(($) => $.game.promptEditor.toolbar.edit)}</TabsTrigger>
          {valuesOffered && <TabsTrigger value="values" disabled={!valuesEnabled}>{t(($) => $.game.promptEditor.toolbar.values)}</TabsTrigger>}
          <TabsTrigger value="preview" disabled={!previewEnabled}>{t(($) => $.game.promptEditor.toolbar.preview)}</TabsTrigger>
        </TabsList>
      )}
      <TabsContent value="edit" className="mt-2 flex-1 min-h-0 data-[state=active]:flex flex-col" {...swipeHandlers}>
        {editPane}
      </TabsContent>
      {valuesOffered && (
        <TabsContent value="values" className="mt-2 flex-1 min-h-0 data-[state=active]:flex flex-col" {...swipeHandlers}>
          {editPane}
        </TabsContent>
      )}
      <TabsContent value="preview" className="mt-2 flex-1 min-h-0 data-[state=active]:flex flex-col" {...swipeHandlers}>
        {previewSurface}
      </TabsContent>
    </Tabs>
  ) : (
    editPane
  );

  // A read-only editor looks broken rather than protected — the caret simply does nothing — and that reads
  // worst at full screen, where the field is the whole window. Say why, and offer the way out.
  const readOnlyNotice = readOnly && readOnlyReason && (
    <div className={cn('flex-shrink-0', cornerClear)}>
      <ReadOnlyNotice reason={readOnlyReason} onRequestEdit={onRequestEdit} />
    </div>
  );

  const body = (
    // The caption doubles as the field's identity for the World Editor's find bar, which otherwise has only
    // the text to go on — and two fields on one panel routinely hold the very same text.
    <div
      ref={(element) => { measureRef(element); bodyRef.current = element; }}
      data-find-field={typeof label === 'string' ? label : undefined}
      data-tour-anchor={tourAnchor}
      {...(historyField !== undefined && fieldFrame(historyField))}
      className={cn('flex flex-col flex-1 min-h-0 gap-2', className)}
    >
      {/* Above the chrome, not below it: the Options panel shows the same notice with nothing above it, so
          anywhere else here makes it jump as you move between a prompt's sub-tabs. */}
      {readOnlyNotice}
      {label && markdown && (
        // A markdown field's caption gets its own row because the formatting toolbar takes the slot it
        // would otherwise sit in — and at full screen on mobile that row is the window's heading, so it
        // centers there the way every other full-screen heading does.
        <div className={cn(
          'flex items-center justify-between gap-2 flex-shrink-0',
          fullscreen && 'max-sm:justify-center',
          cornerClear && [cornerClear, 'max-sm:pl-9'],
        )}>
          {caption}
          {labelAside}
        </div>
      )}
      {/* Label, help, control: a markdown field's help follows its own caption row, and a plain field's
          follows the chrome row that carries its caption. Either way it lands before the editor. */}
      {markdown && hint && <Hint className={cn('flex-shrink-0', !label && !readOnlyNotice && cornerClear)}>{hint}</Hint>}
      {chrome}
      {!markdown && hint && <Hint className="flex-shrink-0">{hint}</Hint>}
      {panes}
      {notice}
    </div>
  );

  return (
    <LexicalComposer initialConfig={initialConfig}>
      <ChipVocabularyContext.Provider value={vocab}>
      <ChipReadsContext.Provider value={chipReads ?? previewValues}>
      <OpenValuesContext.Provider value={openValues ?? NO_OPEN_VALUES}>
      <EditValueContext.Provider value={editValue}>
      <ActiveValueContext.Provider value={activeValue}>
      <PromptDragContext.Provider value={dragKey}>
        {/* A real (nested) dialog rather than a hand-rolled overlay: most of these fields live inside the
            Settings dialog, and Radix parks `pointer-events: none` on the body while one is open — a
            plain portaled div inherits that and renders dead, under Radix's own overlay. Letting Radix
            own the stack also gives the fullscreen its focus trap and Escape for free. */}
        {!hostedFullscreen && morph.mounted ? (
          <>
            {/* While closing, the body is back here and the still-mounted shell above it is just the
                fading panel — so the spacer that held the body's slot open gives way to the body itself. */}
            {fullscreen
              ? <div aria-hidden className="flex-shrink-0" style={{ height: heldHeight ?? undefined }} />
              : body}
            <FullscreenShell
              morph={morph}
              title={ariaLabel ?? t(($) => $.game.promptEditor.field.promptEditor)}
              returnFocus={() => bodyRef.current?.querySelector<HTMLElement>('button[data-edit-fullscreen]:not(:disabled)') ?? editScrollRef.current}
            >
              {fullscreen ? body : null}
            </FullscreenShell>
          </>
        ) : (
          body
        )}
        <FieldHistoryPlugin />
        {vocab.header && <PromptTokenPastePlugin vocab={vocab} />}
        {vocab.refuses && <RefusedChipPastePlugin vocab={vocab} />}
        <ValueSyncPlugin value={value} onChange={onChange} parse={vocab.parse} onExternalValue={resetScroll} />
        <EditablePlugin readOnly={readOnly} />
        <OpenValuesPlugin active={valuesOpen} values={openValues ?? NO_OPEN_VALUES} parse={vocab.parse} pressed={pressedValue} />
        <ValueEdgesPlugin active={valuesOpen} />
        {valuesOpen && <OpenValueLayoutPlugin />}
        {valuesOpen && <ActiveValuePlugin relay={activeValue} />}
        <ChipDragPlugin dragKey={dragKey} vocab={vocab} paletteScope={insertTrigger ? 'shared' : 'editor'} />
        <CaretFollowPlugin onCaret={followCaret} />
        {insertTrigger && !readOnly && (
          <>
            <ChipTypeaheadPlugin trigger={insertTrigger} vocab={vocab} />
            <ChipInsertTargetPlugin vocab={vocab} ownerId={insertOwnerId} />
          </>
        )}
        {!readOnly && children}
      </PromptDragContext.Provider>
      </ActiveValueContext.Provider>
      </EditValueContext.Provider>
      </OpenValuesContext.Provider>
      </ChipReadsContext.Provider>
      </ChipVocabularyContext.Provider>
    </LexicalComposer>
  );
};

export default PromptField;
// scroll-guard: allow native-editor: caret, selection, and editing are bound to the scrolling element
