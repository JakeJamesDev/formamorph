import { useTranslation } from 'react-i18next';
import { createContext, forwardRef, Fragment, useContext, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { GripVertical, ChevronRight, ChevronDown, FolderOpen } from 'lucide-react';
import { GroupIcon } from '@/lib/elementIcons';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Tip } from '@/components/ui/tooltip';
import { fieldFrame } from '@/lib/historyField';
import { cn } from '@/lib/utils';

/** px of indent per nesting level — also the horizontal drag distance that changes a row's depth. */
export const TREE_INDENT = 24;

/** The row's own left padding, in px. Nesting adds to it rather than replacing it, so a top-level tree row
 *  and a flat-list row start their content at the same place. Keep in step with `EDITOR_ROW_PADDING`. */
const ROW_PADDING_X = 8;

/** A tree row's left padding at `depth`, in px. */
const treeRowPaddingLeft = (depth: number): number => ROW_PADDING_X + depth * TREE_INDENT;

/** A group guide's x, in px: centered under the first glyph of the group's own row at `level`, the grip
 *  (24px slot) or, in a list with no grips, the chevron or icon (16px). */
const guideX = (level: number, gripless: boolean): number => ROW_PADDING_X + level * TREE_INDENT + (gripless ? 8 : 12);

/** Rows sit 4px apart, so a guide overruns its row by half that to meet the next row's. */
const GUIDE_OVERRUN = 2;

function TreeGuides({ guides, gripless }: { guides: readonly boolean[]; gripless: boolean }) {
  return guides.map((continues, level) => (
    <Fragment key={level}>
      <span
        aria-hidden
        data-tree-guide={continues ? 'line' : 'end'}
        className="pointer-events-none absolute w-px bg-border"
        style={{
          left: guideX(level, gripless),
          top: -GUIDE_OVERRUN,
          ...(continues ? { bottom: -GUIDE_OVERRUN } : { height: `calc(50% + ${GUIDE_OVERRUN}px)` }),
        }}
      />
      {!continues && <span aria-hidden className="pointer-events-none absolute top-1/2 h-px w-2 bg-border" style={{ left: guideX(level, gripless) }} />}
    </Fragment>
  ));
}

/** Padding and floor height, shared so a row is the same size whichever list drew it. The floor keeps a row
 *  with no actions as tall as one with them, rather than letting the icon buttons decide the height. */
const EDITOR_ROW_PADDING = 'p-2 min-h-14';

/** The divider header's look: no floor height, label then rule. */
const DIVIDER_ROW = 'px-2 py-1';
const DIVIDER_LABEL = 'text-meta font-semibold uppercase tracking-wider';

const DividerRule = ({ selected }: { selected?: boolean }) => (
  <span aria-hidden data-row-rule className={cn('mx-2 h-px min-w-4 flex-grow', selected ? 'bg-primary-foreground/50' : 'bg-border')} />
);

/** The space between rows. Read as row height by anyone comparing two tabs, so it belongs with the row's
 *  own metrics rather than with each list that happens to draw one. */
const EDITOR_ROW_GAP = 'flex flex-col gap-1';

/** Hover for a row action that deletes. A fill chip, not red ink, so it reads on a selected row's primary
 *  fill as well as a plain one. */
export const DESTRUCTIVE_ROW_ACTION_HOVER =
  'hover:bg-destructive-fill hover:text-destructive-foreground hover:focus-visible:ring-destructive-foreground [--state-layer:var(--destructive-foreground)]';

/** One trailing icon button on a row (duplicate, delete, add-entry…). */
export interface EditorRowAction {
  icon: ReactNode;
  /** Deletes or removes the row: the hover turns destructive while the action is available. */
  destructive?: boolean;
  /** Tooltip and accessible name. */
  title: string;
  onClick: () => void;
  disabled?: boolean;
  /** Shows the action unavailable with this reason as its tip. Unlike `disabled`, the tip still opens. */
  disabledReason?: string;
  /** The Authoring Tour anchor on the button, when a tour step points at it. */
  tourAnchor?: string;
}

export interface EditorRowProps {
  /** From the caller's `useSortable`. Dragging stays with the caller; this component only draws. */
  setNodeRef?: (el: HTMLElement | null) => void;
  /** Transform, transition, and drag opacity. Indent comes from `depth`, not from here. */
  style?: CSSProperties;
  /** Nesting level, for trees. Indents the row on top of its shared padding. */
  depth?: number;
  /** `{...attributes, ...listeners}` — applied to the grip, so only the grip starts a drag. */
  gripProps?: HTMLAttributes<HTMLElement>;
  /** Each surface words its drag affordance differently (reorder / nest / move between books). */
  gripTitle?: string;
  /** `false` reserves the grip's slot without drawing one, for a row that cannot be dragged beside rows that
   *  can. `'none'` leaves no slot, for a list where no row drags. */
  grip?: boolean | 'none';
  /** Places the guides under parent rows that leave no grip slot, whatever this row's own grip. */
  guidesGripless?: boolean;

  selected: boolean;
  onSelect: () => void;
  /** Adds a keyboard-operable selection target around the row label. */
  selectionLabel?: string;

  /** 'chevron' for a collapsible row. */
  lead?: 'chevron';
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  /** aria-labels for the chevron as [expand, collapse]. */
  collapseLabels?: [string, string];

  /** The enabled toggle, where the surface offers one. */
  checkbox?: { checked: boolean; onChange: (checked: boolean) => void; ariaLabel?: string; disabled?: boolean; field?: string };
  /** Between the grip and the label (e.g. a folder glyph on group rows). */
  icon?: ReactNode;
  label: ReactNode;
  /** Extra classes on the label itself (e.g. `font-medium` on a header row). */
  labelClass?: string;
  /** Secondary text before the actions, such as a child count. */
  meta?: ReactNode;
  /** Tooltip for {@link EditorRowProps.meta}, which is usually too terse to read on its own. */
  metaTitle?: string;
  /** A badge on the icon's corner, named by this text: the row overrides what it reads from a blueprint.
   *  Needs `icon`; the icon's own tip should say it too. */
  overridden?: string;
  actions?: EditorRowAction[];

  /** Draws the row as a divider header, muted while unselected: a small uppercase label and a rule running
   *  to the meta. It leads with `icon`, or with a folder that opens with the row. */
  heading?: 'icon' | 'folder';

  /** The tree's group guides beside the row, one per ancestor level (see `treeGuides`). A nested row that
   *  has them fills its selection and hover from its own indent, clear of the guides. */
  guides?: readonly boolean[];

  /** The row heads a body attached below it, so only its top corners round. */
  attached?: boolean;
  className?: string;
  /** `data-testid` on the row. */
  testId?: string;
  /** The tree row's id, as `data-tree-row`, so the List Editor can measure it for the fit. */
  treeRowId?: string;
}

/** Clears a list's selection. Provided around a list-detail list, so a click on its selected row deselects it. */
const EditorRowDeselect = createContext<(() => void) | null>(null);
export const EditorRowDeselectProvider = EditorRowDeselect.Provider;

/**
 * One row of a World Editor list: grip, optional chevron and enabled toggle, a label, optional trailing
 * meta, and icon actions. Every list and tree in the editor draws through this, so spacing, truncation,
 * and hit sizes are decided once instead of drifting per tab. Purely presentational — the caller owns its
 * own drag context and passes the sortable plumbing in.
 */
export function EditorRow({
  setNodeRef,
  style,
  depth = 0,
  gripProps,
  gripTitle,
  grip = true,
  guidesGripless,
  selected,
  onSelect,
  selectionLabel,
  lead,
  collapsed,
  onToggleCollapse,
  collapseLabels,
  checkbox,
  icon,
  label,
  labelClass,
  meta,
  metaTitle,
  overridden,
  actions,
  heading,
  guides,
  attached,
  className,
  testId,
  treeRowId,
}: EditorRowProps) {
  const { t } = useTranslation('game');
  // Selected rows sit on the primary fill, so their chrome has to invert with them.
  const chrome = selected ? 'text-primary-foreground' : 'text-muted-foreground';
  // A parent row draws the divider rule after its name, so the rule grows in place of the label.
  const parentRule = !heading && lead === 'chevron';
  const labelLook = heading ? DIVIDER_LABEL : parentRule ? undefined : 'flex-grow';
  const inset = guides !== undefined && depth > 0;
  const corners = attached ? 'rounded-t-md' : 'rounded-md';
  const deselect = useContext(EditorRowDeselect);
  const press = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    if (selected && deselect) deselect();
    else onSelect();
  };
  const leadSlot = lead === 'chevron' ? (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onToggleCollapse?.(); }}
      className="shrink-0"
      aria-label={collapsed ? collapseLabels?.[0] ?? t(($) => $.game.editorRow.expand) : collapseLabels?.[1] ?? t(($) => $.game.editorRow.collapse)}
    >
      {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
    </button>
  ) : null;
  // The grip takes its tab stop from the caller's drag attributes, so it is already reachable.
  const gripSlot = grip === 'none' ? null : grip ? (
    <Tip tip={gripTitle ?? t(($) => $.game.editorRow.dragToReorder)}>
      <span
        {...gripProps}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'shrink-0 cursor-grab touch-none rounded-sm px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
          chrome,
        )}
      >
        <GripVertical className="h-4 w-4" />
      </span>
    </Tip>
  ) : (
    <span className="w-6 shrink-0" aria-hidden="true" />
  );
  return (
    <div
      ref={setNodeRef}
      style={depth ? { ...style, paddingLeft: treeRowPaddingLeft(depth) } : style}
      onClick={press}
      // Marks the row for anything that has to bring the selection on screen without owning the list —
      // the find bar selects an item in a tree it never rendered.
      data-editor-row-selected={selected || undefined}
      data-testid={testId}
      data-tree-row={treeRowId}
      className={cn(
        heading ? DIVIDER_ROW : EDITOR_ROW_PADDING,
        'cursor-pointer transition-colors flex items-center gap-1',
        corners,
        inset ? 'group/row relative isolate' : selected ? 'bg-primary' : 'hover:bg-secondary',
        selected && 'text-primary-foreground',
        heading && !selected && 'text-muted-foreground',
        className,
      )}
    >
      {inset && (
        <span
          aria-hidden
          data-row-fill
          className={cn('pointer-events-none absolute inset-y-0 right-0 -z-10 transition-colors', corners, selected ? 'bg-primary' : 'group-hover/row:bg-secondary')}
          style={{ left: depth * TREE_INDENT }}
        />
      )}
      {guides && <TreeGuides guides={guides} gripless={guidesGripless ?? grip === 'none'} />}
      {/* The grip leads, so the grips of every row at one depth line up. */}
      {gripSlot}
      {leadSlot}
      {checkbox && (
        <Tip tip={checkbox.checked ? t(($) => $.game.editorRow.enabledTip) : t(($) => $.game.editorRow.disabledTip)}>
          <Checkbox
            checked={checkbox.checked}
            disabled={checkbox.disabled}
            onCheckedChange={(v) => checkbox.onChange(v === true)}
            onClick={(e) => e.stopPropagation()}
            aria-label={checkbox.ariaLabel}
            {...(checkbox.field !== undefined && fieldFrame(checkbox.field))}
            className={cn(
              'mx-1 shrink-0',
              selected && 'border-primary-foreground data-[state=checked]:border-primary-foreground data-[state=checked]:bg-primary-foreground data-[state=checked]:text-primary',
            )}
          />
        </Tip>
      )}
      {icon && overridden ? (
        // A badge on the glyph's corner, so marking a row never moves its label.
        <span className="relative inline-flex shrink-0">
          {icon}
          <span
            role="img"
            aria-label={overridden}
            className={cn(
              'pointer-events-none absolute -top-px left-0 h-1.5 w-1.5 rounded-full',
              selected ? 'bg-primary-foreground' : 'bg-primary',
            )}
          />
        </span>
      ) : heading === 'folder' ? (
        collapsed ? <GroupIcon className="h-4 w-4 shrink-0" aria-hidden /> : <FolderOpen className="h-4 w-4 shrink-0" aria-hidden />
      ) : icon}
      {/* Truncates rather than wrapping: a long name must never push the actions off the row. */}
      {selectionLabel ? (
        <button
          type="button"
          aria-label={selectionLabel}
          onClick={press}
          className={cn(
            'min-w-0 truncate rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
            labelLook,
            labelClass,
          )}
        >
          {label}
        </button>
      ) : (
        <span className={cn('min-w-0 truncate', labelLook, labelClass)}>{label}</span>
      )}
      {(heading || parentRule) && <DividerRule selected={selected} />}
      {meta !== undefined && (
        // The meta is the one place a row says something only a tip spells out, so it takes a tab stop of
        // its own — and only while it has a tip to give.
        <Tip tip={metaTitle} labelsChild={false}>
          <span
            tabIndex={metaTitle ? 0 : undefined}
            className={cn('shrink-0 text-meta mr-1', selected ? 'text-primary-foreground/80' : 'text-muted-foreground')}
          >
            {meta}
          </span>
        </Tip>
      )}
      {actions?.map((action) => (
        <Tip key={action.title} tip={action.disabledReason ?? action.title}>
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              'shrink-0 border-transparent',
              chrome,
              action.destructive && !action.disabledReason && !action.disabled && DESTRUCTIVE_ROW_ACTION_HOVER,
              action.disabledReason && 'cursor-not-allowed opacity-50',
            )}
            onClick={(e) => { e.stopPropagation(); if (!action.disabledReason) action.onClick(); }}
            disabled={action.disabled}
            aria-disabled={action.disabledReason ? true : undefined}
            aria-label={action.title}
            data-tour-anchor={action.tourAnchor}
          >
            {action.icon}
          </Button>
        </Tip>
      ))}
    </div>
  );
}

/**
 * The column an editor list's rows render in. Trees and flat lists both wrap their rows in it, so a row
 * has the same spacing on every tab.
 */
export const EditorRowList = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  // The ref is forwarded because a list can also be a drop target (the Dictionary's zones).
  ({ children, className, ...props }, ref) => (
    <div ref={ref} className={cn(EDITOR_ROW_GAP, className)} {...props}>{children}</div>
  ),
);
EditorRowList.displayName = 'EditorRowList';
