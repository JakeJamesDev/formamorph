import {
  createContext, Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type RefObject,
} from 'react';
import {
  Background, Handle, MiniMap, Panel,
  Position, ReactFlow, ReactFlowProvider, useConnection, useNodesState, useReactFlow, useStoreApi,
  type Edge, type Node, type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { i18n } from '@/i18n/instance';
import { formatList } from '@/i18n/formatLocale';
import {
  AlertTriangle, AlignHorizontalDistributeCenter, AlignStartHorizontal, AlignStartVertical,
  AlignVerticalDistributeCenter, CornerDownRight, Flag, Grid2x2, ImagePlus,
  LayoutGrid, Magnet, Maximize2, Megaphone, Minus, Pencil, Redo2, Spline, SquareCheck, Star,
  Undo2, X,
} from 'lucide-react';
import EntityPickCard, { type PickState } from '@/managers/EntityPickCard';
import type { EntityPick } from '@/managers/useEntityPick';
import { pickMarks, togglePick, type PickMark, type PickMode } from '@/lib/entityPicking';
import { routineView, type RoutineMark, type RoutineSpan } from '@/lib/canvasRoutine';
import { MINUTES_PER_DAY } from '@/lib/gameClock';
import { pickKeyEntries, routineKeyEntries } from '@/lib/canvasKey';
import { KNOWN_NEARBY_MARK, KNOWN_ROUTINE_MARK } from '@/lib/canvasMarks';
import { CanvasKey } from '@/managers/CanvasKey';
import type { PlacedActionKind } from '@/lib/routineEditing';
import {
  routineDragSources, routineMapClick, routineMapDrag, routineMapStatus, routineShownStatus, type RoutineMapEdit,
} from '@/lib/routineMapEditing';
import { CLEARS_ROUTINE_SELECTION, KEEPS_ROUTINE_SELECTION, useRoutineSelection } from '@/lib/routineSelection';
import { LocationIcon } from '@/lib/elementIcons';
import { slicesToRead, useAuthoredWorldPick, useDerivedWorld, useWorldActions, type DerivedWorld } from '@/contexts/authoredWorldStore';
import type { GameDataActions } from '@/contexts/GameDataContext';
import type { WorldSlices } from '@/lib/editorHistory';
import FullscreenShell from '@/components/FullscreenShell';
import { FloatingEdge } from '@/components/FloatingEdge';
import { routineFlowEdge, toFlowEdge } from '@/lib/canvasEdges';
import { useCanvasConnectionStyle, useCanvasGridVisible, useCanvasSnap } from '@/lib/canvasPrefs';
import { CONNECTION_STYLES, isConnectionStyle, type ConnectionStyle } from '@/lib/canvasEdgePath';
import { useDevRoute } from '@/lib/devRouter';
import { useMorphFullscreen } from '@/lib/useMorphFullscreen';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import { Separator } from '@/components/ui/separator';
import {
  ContextMenu, ContextMenuCheckboxItem, ContextMenuContent, ContextMenuGroup, ContextMenuItem,
  ContextMenuLabel, ContextMenuRadioGroup, ContextMenuRadioItem, ContextMenuSeparator, ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { CorrectionMenuSection } from '@/components/corrections/CorrectionMenuSection';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { labelPlaceholders } from '@/lib/placementLetters';
import { describePlaceholders } from '@/lib/placeholders';
import {
  applyCanvasDrops, applyCanvasIntent, beginCanvasDrag, buildLocationCanvas, canvasFocus, CANVAS_GRID,
  connectIntent, hintKey, implicitCanvasEdges,
  nudgeKey, isStationaryClick, leafTarget,
  LONG_PRESS_MS, multiDropIntents, TOUCH_SLOP, unnamedLocation,
  type CanvasDragSession, type CanvasIntent, type CanvasNodeData,
} from '@/lib/locationCanvas';
import type { TravelHintFocus } from '@/components/editor/TravelHintPair';
import { ConnectionInspector } from '@/managers/ConnectionInspector';
import {
  canvasMenuSections, type CanvasMenuItem, type CanvasMenuSection,
} from '@/lib/canvasMenu';
import { useWorldHistory } from '@/contexts/worldRecorder';
import type { StepKey } from '@/lib/editorHistory';
import { useCanvasCommits } from '@/managers/useCanvasCommits';
import { isEditableTarget } from '@/lib/editableTarget';
import { holderOf } from '@/lib/locationTree';
import { autoArrange, autoArrangeAll } from '@/lib/locationArrange';
import {
  alignLocations, distributeLocations, nudgeLocations, type AlignEdge, type DistributeAxis,
} from '@/lib/locationAlign';
import { searchLocations, type LocationMatch } from '@/lib/locationSearch';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import { cn } from '@/lib/utils';
import type { Entity, GameLocation, LegKey } from '@/types';
import { CanvasControlButton, CanvasControls } from '@/components/CanvasControls';
import { Tip } from '@/components/ui/tooltip';
import { MapBackgroundLayer, type MapGesture } from '@/components/MapBackgroundLayer';
import { mapImages } from '@/lib/mapBackground';
import { MapBackgroundPanel, type MapBackgroundPanelMode } from '@/managers/MapBackgroundPanel';
import { useMapBackground } from '@/managers/useMapBackground';
import { Meta } from '@/components/ui/typography';

/**
 * The Locations canvas: the world's navigable shape as a map, and the primary place to draw on it. What a
 * gesture *means* comes from `lib/locationCanvas` — which boxes nest, which arrows exist, and what dragging
 * between two of them asks the world to become — so the graph's rules are testable without mounting a canvas.
 * What is left here is drawing, and handing each gesture's intent to the editor's own write path, which is
 * why an edit made here and one made in the list panel are the same edit to the same record — and why
 * dragging a location into a box nests it there, in the same world the list view is reading.
 */

// xyflow requires a node's data to be indexable; the mapper's shape is the useful half of it.
type LocationNodeType = Node<CanvasNodeData & Record<string, unknown>>;

/**
 * Where a drag in flight would land, as the boxes on the map need to read it. A whole selection is dragged as
 * one gesture but lands a location at a time, so this is every box that would take one of them, and whether
 * any of them is on its way back out to the top level. `active` tells a drag clear of every box apart from
 * no drag at all.
 */
interface DropTarget {
  active: boolean;
  into: string[];
  toTopLevel: boolean;
}

const IDLE: DropTarget = { active: false, into: [], toTopLevel: false };

/** A canvas with no world overview holds no Map Background. */
const NO_OVERVIEW = {};
const IGNORE_OVERVIEW = () => {};

/** A Map Background gesture's History label, read when the step is recorded. */
const mapStepLabel = (gesture: MapGesture): string => {
  switch (gesture) {
    case 'move': return i18n.t(($) => $.editor.locationCanvas.mapStepMove);
    case 'resize': return i18n.t(($) => $.editor.locationCanvas.mapStepResize);
  }
};

const sameDropTarget = (a: DropTarget, b: DropTarget) =>
  a.active === b.active && a.toTopLevel === b.toTopLevel
  && a.into.length === b.into.length && a.into.every((id, i) => id === b.into[i]);

/**
 * The childless location the drag has rested on long enough to nest into. Its own channel rather than a field
 * of the drop target: that is written on a drag frame, and a dwell fires while the pointer is *still*, so a
 * highlight waiting for the next frame would be one that never arrives.
 */
const ArmedLeafContext = createContext<string | null>(null);

/** How long a drag rests on a leaf before that leaf will take it. A deliberate pause, in the same
 *  neighborhood as the hold a finger uses to pick a box out. */
const NEST_DWELL_MS = LONG_PRESS_MS;
const DropTargetContext = createContext<DropTarget>(IDLE);

/**
 * The location the canvas has just traveled to, marked until the author has had time to see where they
 * landed. Carried as context rather than on the node itself: a flash is a moment, and writing one onto the
 * node data would redraw every box on the map to say something about one of them.
 */
const FlashContext = createContext<string | null>(null);

/** How long a box stays marked after the map travels to it. */
const FLASH_MS = 1400;

/** How long a hover outlasts the pointer leaving a box or an arrow. */
const HOVER_GRACE_MS = 250;

/** Marked as arrived-at: the ring a selected box wears, in the accent color and pulsing where motion is
 *  welcome. Stands in place of the selection ring rather than beside it — two rings on one box is one ring. */
const flashRing = 'ring-2 ring-primary motion-safe:animate-pulse';

/** Every location's mark while an entity is picked; null when none is. */
const PickMarkContext = createContext<Map<string, PickMark> | null>(null);

/** Every location's Routine-view mark while an entity's routine is on show; null otherwise. */
const RoutineMarkContext = createContext<Map<string, RoutineMark> | null>(null);

const NO_SOURCES: ReadonlySet<string> = new Set();

/** Where a routine drag may start, as `routineDragSources` reads it. */
const RoutineSourceContext = createContext<ReadonlySet<string>>(NO_SOURCES);

const ROUTINE_RING: Record<PlacedActionKind, string> = {
  stay: 'bg-routine-stay/20 ring-2 ring-routine-stay',
  wander: 'bg-routine-wander/20 ring-2 ring-routine-wander',
  patrol: 'bg-routine-patrol/20 ring-2 ring-routine-patrol',
};
const NEUTRAL_RING = 'ring-2 ring-muted-foreground';
const ROUTINE_BADGE: Record<PlacedActionKind, string> = {
  stay: 'bg-routine-stay/25 ring-routine-stay', wander: 'bg-routine-wander/25 ring-routine-wander', patrol: 'bg-routine-patrol/25 ring-routine-patrol',
};

/** How a box draws in the Routine view: its action's color or the neutral ring, the same ring where another Start
 *  of a Generic entity begins, a dashed outline where it can be led, and a fade where it can never go. */
const routineClass = (mark: RoutineMark | undefined) => cn(
  mark?.kind === 'routine' && (mark.tone ? ROUTINE_RING[mark.tone] : NEUTRAL_RING),
  mark?.kind === 'here' && NEUTRAL_RING,
  mark?.kind === 'reach' && 'outline-dashed outline-2 outline-offset-2 outline-muted-foreground',
  mark?.kind === 'faded' && 'opacity-30',
);

const RoutineIcons = ({ mark }: { mark: RoutineMark | undefined }) => {
  const { t } = useTranslation('editor');
  return (
  <>
    {mark?.begin && <Flag className="h-4 w-4 shrink-0 text-foreground" aria-label={t(($) => $.editor.locationCanvas.startsHere)} />}
    {mark?.badge && mark.tone && (
      <span data-routine-badge className={cn('shrink-0 rounded px-1 text-meta font-medium text-foreground ring-1', ROUTINE_BADGE[mark.tone])}>
        {mark.badge}
      </span>
    )}
  </>
  );
};

const SPAN_FILL: Record<RoutineSpan['tone'], string> = {
  stay: 'bg-routine-stay', wander: 'bg-routine-wander', patrol: 'bg-routine-patrol', free: 'bg-muted-foreground/60',
};
/** One span of a box's day, its time and what the entity does then. */
const spanText = (t: TFunction<'editor'>, span: RoutineSpan): string => {
  switch (span.tone) {
    case 'stay': return t(($) => $.editor.locationCanvas.spanStay, { time: span.time });
    case 'wander': return t(($) => $.editor.locationCanvas.spanWander, { time: span.time });
    case 'patrol': return t(($) => $.editor.locationCanvas.spanPatrol, { time: span.time });
    case 'free': return t(($) => $.editor.locationCanvas.spanFree, { time: span.time });
  }
};
const dayPct = (minute: number) => `${(minute / MINUTES_PER_DAY) * 100}%`;

/** A box's day on a thin Dawn-to-Dawn bar along its foot: colored where the entity can be there. `slim` fits the
 *  name row of a box that holds others. */
const RoutineDayBar = ({ mark, slim = false }: { mark: RoutineMark | undefined; slim?: boolean }) => {
  const { t } = useTranslation('editor');
  if (!mark?.spans?.length) return null;
  const text = formatList(mark.spans.map((s) => spanText(t, s)), 'unit');
  return (
    <Tip tip={text} labelsChild={false}>
      <span
        role="img" aria-label={text} data-routine-day
        className={cn('absolute inset-x-1.5 overflow-hidden rounded-full bg-muted-foreground/20', slim ? 'bottom-px h-1' : 'bottom-1 h-1.5')}
      >
        {mark.spans.flatMap((s, i) => s.pieces.map(([from, to]) => (
          <span key={`${i}-${from}`} className={cn('absolute inset-y-0', SPAN_FILL[s.tone])} style={{ left: dayPct(from), width: dayPct(to - from) }} />
        )))}
      </span>
    </Tip>
  );
};

/** The data attributes a test or a dev read finds a box's Routine-view mark by. */
const routineData = (mark: RoutineMark | undefined) => ({
  'data-routine-mark': mark?.kind,
  'data-routine-tone': mark?.tone,
});

/** How a box draws its pick mark: a solid tint for the entity's locations, a dashed outline over each pick
 *  (a group's box encloses its whole subtree), and a fade for the rest. */
const pickClass = (mark: PickMark | undefined) => cn(
  (mark?.kind === 'member' || mark?.kind === 'routine') && KNOWN_ROUTINE_MARK,
  mark?.kind === 'nearby' && KNOWN_NEARBY_MARK,
  mark?.pick && 'outline-dashed outline-2 outline-offset-2 outline-primary',
  mark?.kind === 'faded' && 'opacity-30',
);

const PickIcons = ({ mark }: { mark: PickMark | undefined }) => {
  const { t } = useTranslation('editor');
  return (
    <>
      {mark?.kind === 'member' && <LocationIcon className="h-4 w-4 shrink-0 text-primary" aria-label={t(($) => $.editor.locationCanvas.entityLocation)} />}
      {mark?.pick && <Megaphone className="h-4 w-4 shrink-0 text-primary" aria-label={t(($) => $.editor.locationCanvas.knownInPick)} />}
    </>
  );
};

/** The badges a node carries: where a new game may begin, and where a player can never arrive. */
const NodeBadges = ({ data }: { data: CanvasNodeData }) => {
  // The Routine view puts its own Start flag in place of the star.
  const { t } = useTranslation('editor');
  const routine = useContext(RoutineMarkContext) !== null;
  return (
    <>
      {data.isStarting && !routine && <Star className="h-3.5 w-3.5 shrink-0 text-primary" aria-label={t(($) => $.editor.locationCanvas.startingLocation)} />}
      {data.unreachable && (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-destructive" aria-label={t(($) => $.editor.locationCanvas.unreachable)} />
      )}
    </>
  );
};

/**
 * Where a Connection is drawn from and dropped onto. Edges attach to a node's center and are clipped to its
 * border by `FloatingEdge`, so neither handle is where an arrow visibly lands.
 *
 * The source is a small grip on the node's edge, so dragging the box still moves the box. The drop target
 * only exists while a Connection is being drawn, and covers the whole box — the author aims at a location
 * rather than at a dot. A group's cover is its title strip, so the sub-locations inside it stay their own
 * targets.
 */
const EdgeAnchors = ({ id, dropHeight }: { id: string; dropHeight: '!h-full' | '!h-9' }) => {
  const drawing = useConnection((c) => c.inProgress);
  // Hidden rather than removed while picking: edges attach to the handles xyflow measured at mount.
  const pickMarksShown = useContext(PickMarkContext) !== null;
  const routineShown = useContext(RoutineMarkContext) !== null;
  const picking = pickMarksShown || routineShown;
  const routineSource = useContext(RoutineSourceContext).has(id);
  const { t } = useTranslation('editor');
  return (
    <>
      {/* No tip in the Routine view: a tip that appears at runtime remounts the grip and the drag never starts. */}
      <Tip tip={picking ? undefined : t(($) => $.editor.locationCanvas.dragToConnect)}>
        <Handle
          type="source"
          position={Position.Right}
          data-routine-source={routineSource || undefined}
          className={cn(
            '!h-3 !w-3 !border-2 !border-background !bg-primary opacity-0 transition-opacity',
            routineSource ? '!h-3.5 !w-3.5 opacity-100' : picking ? '!pointer-events-none' : 'group-hover/node:opacity-100',
          )}
        />
      </Tip>
      <Handle
        type="target"
        position={Position.Left}
        // xyflow marks the handle under the cursor `connectingto`, and `valid` only when the drop would be
        // accepted — so a pair that already has a Connection lights up as refused instead of silently
        // swallowing the drag.
        className={cn(
          '!left-0 !top-0 !w-full !transform-none !rounded-md !border-0 !opacity-0',
          '!bg-destructive/15 [&.valid]:!bg-primary/15 [&.connectingto]:!opacity-100',
          dropHeight,
          drawing ? '' : '!pointer-events-none',
        )}
      />
    </>
  );
};

/** A location with no sub-locations: one box carrying its name. */
const LocationNode = ({ id, data, selected }: NodeProps<LocationNodeType>) => {
  const { t } = useTranslation('editor');
  const flashing = useContext(FlashContext) === id;
  // Armed by a drag resting on it: this box is about to become one holding what is being dragged, and saying
  // so before the release is what lets the author bail by moving away.
  const armed = useContext(ArmedLeafContext) === id;
  const mark = useContext(PickMarkContext)?.get(id);
  const routine = useContext(RoutineMarkContext)?.get(id);
  return (
    // The box already carries its own name; the tip only says it cannot be reached.
    <Tip tip={data.unreachable ? t(($) => $.editor.locationCanvas.unreachable) : undefined} labelsChild={false}>
      <div
        data-drop-target={armed || undefined}
        data-flash={flashing || undefined}
        data-pick-mark={mark?.kind}
        {...routineData(routine)}
        className={cn(
          'group/node relative flex h-full w-full items-center justify-center gap-1.5 rounded-md border bg-card px-3 text-label text-card-foreground',
          data.unreachable && 'border-destructive',
          pickClass(mark),
          routineClass(routine),
          flashing ? flashRing : selected && 'ring-2 ring-ring',
          armed && 'bg-primary/10 ring-2 ring-primary',
        )}
      >
        <EdgeAnchors id={id} dropHeight="!h-full" />
        <NodeBadges data={data} />
        <span className="truncate">{data.label}</span>
        <PickIcons mark={mark} />
        <RoutineIcons mark={routine} />
        <RoutineDayBar mark={routine} />
      </div>
    </Tip>
  );
};

/** A location holding sub-locations: a box around them, named along its top. Being inside the box *is* the
 *  free travel to and from it, which is why no line joins a parent to its children. */
const LocationGroupNode = ({ id, data, selected }: NodeProps<LocationNodeType>) => {
  const { t } = useTranslation('editor');
  // Named while the drag is still in the air: this is the box that would come to hold what is being moved.
  const willTakeTheDrop = useContext(DropTargetContext).into.includes(id);
  const flashing = useContext(FlashContext) === id;
  const mark = useContext(PickMarkContext)?.get(id);
  const routine = useContext(RoutineMarkContext)?.get(id);
  return (
    <Tip tip={data.unreachable ? t(($) => $.editor.locationCanvas.unreachable) : undefined} labelsChild={false}>
      <div
        data-drop-target={willTakeTheDrop || undefined}
        data-flash={flashing || undefined}
        data-pick-mark={mark?.kind}
        {...routineData(routine)}
        className={cn(
          'group/node h-full w-full rounded-md border bg-muted/40',
          data.unreachable && 'border-destructive',
          pickClass(mark),
          routineClass(routine),
          flashing ? flashRing : selected && 'ring-2 ring-ring',
          willTakeTheDrop && 'bg-primary/10 ring-2 ring-primary',
        )}
      >
        <EdgeAnchors id={id} dropHeight="!h-9" />
        <div className="relative flex items-center gap-1.5 rounded-t-md border-b bg-card px-3 py-1.5 text-label text-card-foreground">
          <NodeBadges data={data} />
          <span className="truncate">{data.label}</span>
          <PickIcons mark={mark} />
          <RoutineIcons mark={routine} />
          <RoutineDayBar mark={routine} slim />
        </div>
      </div>
    </Tip>
  );
};

/**
 * Leaving every box is a real outcome, so it gets a real target: the whole pane, framed and named, standing
 * in for the box there isn't one of. Only when it would be a change — a location already standing on its own
 * is dragged around the map constantly, and framing the pane for every one of those says nothing.
 *
 * Drawn on the canvas surface itself: xyflow's own full-pane container, stacked above the grid but beneath
 * the pane and every box on it, so it reads as the ground the location is being set down on. A Panel is the
 * wrong tool here twice over — it is anchored to one edge, and it floats over the map like a piece of chrome
 * the location is being filed into.
 */
const TopLevelDrop = () => {
  const { t } = useTranslation('editor');
  const { active, toTopLevel } = useContext(DropTargetContext);
  if (!active || !toTopLevel) return null;
  return (
    <div
      data-testid="canvas-top-level-drop"
      style={{ zIndex: 0 }}
      className="react-flow__container pointer-events-none border-2 border-dashed border-primary bg-primary/5"
    >
      <span className="m-2 inline-block rounded bg-primary px-2 py-0.5 text-meta text-primary-foreground">
        {t(($) => $.editor.locationCanvas.topLevel)}
      </span>
    </div>
  );
};

const nodeTypes = { location: LocationNode, locationGroup: LocationGroupNode };
const edgeTypes = { floating: FloatingEdge };

/**
 * What a right-click was aimed at, which is what the menu is a menu *of*: one location, the whole selection,
 * or the open pane. A right-click on a node that is part of a multi-selection is aimed at the selection —
 * the author is pointing at the group they just composed, not at whichever member fell under the cursor.
 */
type MenuTarget =
  | { kind: 'node'; id: string }
  | { kind: 'selection' }
  | { kind: 'pane' };

/**
 * The canvas's own right-click menu, standing in for the browser's. It carries what is being done to the map
 * and the choices that describe how it is drawn, so the surface itself stays free of chrome.
 *
 * Drawn as the groups `canvasMenuSections` hands over, ruled off from each other: walking an edit back, doing
 * something to what was clicked, and changing how the map is drawn are different kinds of thing, and one
 * unbroken run of rows leaves the author to work that out by trying.
 *
 * Radix owns the placement: portaled above the panels the canvas sits inside, flipped back into view at a
 * viewport edge, and dismissed, focused and walked by the arrows the way every other menu in the app is.
 */
const CanvasMenu = ({ sections, menuRef, frameRef }: {
  sections: CanvasMenuSection[];
  /** Lets the keydown scope count the portaled menu as the canvas (see `trackPointer`). */
  menuRef: RefObject<HTMLDivElement | null>;
  /** Where focus goes back to on close — the pane takes none of its own, so nothing else is left holding it. */
  frameRef: RefObject<HTMLDivElement | null>;
}) => {
  const { t } = useTranslation('editor');
  return (
  <ContextMenuContent
    ref={menuRef}
    aria-label={t(($) => $.editor.locationCanvas.canvasOptions)}
    className="min-w-44"
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      frameRef.current?.focus({ preventScroll: true });
    }}
  >
    {sections.map((section, index) => (
      <Fragment key={section.items.map((item) => item.label).join('|')}>
        {index > 0 && <ContextMenuSeparator />}
        {/* Above the first flat action set, as the menu rule places it. */}
        {!section.title && sections.findIndex((other) => !other.title) === index && <CorrectionMenuSection />}
        {section.items[0]?.exclusive
          // One choice between each other, so the group is what carries which one is taken. The title is the
          // group's accessible name as well as its printed label, so a screen reader hears which set a radio
          // belongs to.
          ? (
            <ContextMenuRadioGroup
              aria-label={section.title}
              value={section.items.find((item) => item.checked)?.label ?? ''}
            >
              {section.title && <ContextMenuLabel>{section.title}</ContextMenuLabel>}
              {section.items.map((item) => (
                <ContextMenuRadioItem key={item.label} value={item.label} checked={item.checked} onSelect={item.onSelect}>
                  {item.label}
                </ContextMenuRadioItem>
              ))}
            </ContextMenuRadioGroup>
          )
          : section.title
          // The grammar the section builder follows: a titled, non-exclusive set is a set of checkboxes — a
          // row that answers "which one?" on its own rather than against the rest of the set.
          ? (
            <ContextMenuGroup aria-label={section.title}>
              <ContextMenuLabel>{section.title}</ContextMenuLabel>
              {section.items.map((item) => (
                <ContextMenuCheckboxItem key={item.label} checked={item.checked} onSelect={item.onSelect}>
                  {item.label}
                </ContextMenuCheckboxItem>
              ))}
            </ContextMenuGroup>
          )
          : section.items.map((item) => (
            <ContextMenuItem key={item.label} disabled={item.disabled} onSelect={item.onSelect}>
              {/* Every action row carries an icon; labels align on it, as the Main Menu menu's do. */}
              {item.icon && <item.icon className="h-4 w-4 shrink-0" />}
              {item.label}
            </ContextMenuItem>
          ))}
      </Fragment>
    ))}
  </ContextMenuContent>
  );
};

/**
 * Finding a location on a map too big to read. Full screen only: the pane shows a handful of boxes an author
 * can already see, and the window is where a world large enough to get lost in is worked on.
 *
 * Which locations a query names is `lib/locationSearch`'s answer, path and ordering included, so what counts
 * as a match is settled without a canvas. All this does is take the typing and hand back the chosen id.
 */
const LocationSearch = ({ find, onPick }: {
  find: (query: string) => LocationMatch[];
  onPick: (id: string) => void;
}) => {
  const { t } = useTranslation('editor');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const matches = useMemo(() => find(query), [find, query]);
  // A shrinking result list must not leave the highlight past its end — the next Enter would find nothing.
  const at = Math.min(active, Math.max(matches.length - 1, 0));

  const pick = (match: LocationMatch | undefined) => {
    if (!match) return;
    onPick(match.id);
    // The query stays: an author reading a name off the list is often on their way to the next one.
    setActive(0);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => (current + step + matches.length) % Math.max(matches.length, 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      pick(matches[at]);
    }
    // Escape is deliberately not taken: it is the way out of the full-screen window everywhere else in the
    // app, and the dialog answers it before this box ever could.
  };

  const listId = 'canvas-search-results';
  return (
    // Below the toolbar on a window too narrow to hold both across: the tools span the top edge there, and a
    // box sitting under them is a box that cannot be typed into.
    <Panel position="top-left" className="!m-2 w-64 max-sm:!mt-16">
      <SearchField
        value={query}
        onChange={(next) => { setQuery(next); setActive(0); }}
        onKeyDown={onKeyDown}
        placeholder={t(($) => $.editor.locationCanvas.findLocation)}
        aria-label={t(($) => $.editor.locationCanvas.findLocation)}
        role="combobox"
        aria-expanded={matches.length > 0}
        aria-controls={listId}
        aria-activedescendant={matches.length ? `${listId}-${at}` : undefined}
        autoComplete="off"
        inputClassName="bg-card"
      />
      {!!query.trim() && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t(($) => $.editor.locationCanvas.matchingLocations)}
          className="mt-1 max-h-64 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {matches.map((match, index) => (
            <li
              key={match.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === at}
              // Pressed rather than clicked: a click would land after the box had lost focus to it, and the
              // author's next keystroke would go nowhere.
              onMouseDown={(e) => { e.preventDefault(); pick(match); }}
              className={cn(
                'cursor-pointer rounded px-2 py-1.5 text-label',
                index === at ? 'bg-accent text-accent-foreground' : 'hover:bg-accent hover:text-accent-foreground',
              )}
            >
              <div className="truncate">{match.label}</div>
              {/* Where it sits, for the two rooms sharing a name that the map tells apart by their boxes. */}
              {!!match.path.length && (
                <div className="truncate text-meta text-muted-foreground">{match.path.join(' › ')}</div>
              )}
            </li>
          ))}
          {!matches.length && (
            <Meta as="li" className="px-2 py-1.5">{t(($) => $.editor.locationCanvas.noMatches)}</Meta>
          )}
        </ul>
      )}
    </Panel>
  );
};

/**
 * The whole map at a glance, with the pane's own view drawn on it — full screen only, where there is room for
 * it and a map big enough to need it. Colored from the app's own tokens rather than the library's defaults,
 * so it is the same map in either theme.
 */
const CanvasMiniMap = ({ onNavigate }: { onNavigate: (at: { x: number; y: number }) => void }) => {
  // A drag across the minimap ends in a click, and the library hands that click on with no idea a pan just
  // happened — taken at face value it would throw the view to wherever the finger came off. Where the press
  // began is what tells the two apart, exactly as it does for the canvas's own right button.
  const { t } = useTranslation('editor');
  const pressedAt = useRef<{ x: number; y: number } | null>(null);
  return (
    <div onPointerDownCapture={(e) => { pressedAt.current = { x: e.clientX, y: e.clientY }; }}>
      <MiniMap
        pannable
        zoomable
        ariaLabel={t(($) => $.editor.locationCanvas.minimap)}
        onClick={(event, position) => {
          if (isStationaryClick(pressedAt.current, { x: event.clientX, y: event.clientY })) onNavigate(position);
        }}
        /* eslint-disable i18next/no-literal-string -- theme token colors, not text */
        bgColor="hsl(var(--muted))"
        maskColor="hsl(var(--background) / 0.6)"
        maskStrokeColor="hsl(var(--primary))"
        maskStrokeWidth={2}
        nodeColor="hsl(var(--muted-foreground))"
        nodeStrokeColor="hsl(var(--border))"
        /* eslint-enable i18next/no-literal-string */
        className="!bottom-2 !right-2 rounded-md border shadow-md"
      />
    </div>
  );
};

/** The two edges a selection can be brought onto, and the two axes it can be spread along. Each carries how
 *  many boxes the command needs to mean anything: an edge takes two, an even spacing takes three. */
const alignTools: { label: () => string; Icon: typeof AlignStartVertical; edge: AlignEdge }[] = [
  { label: () => i18n.t(($) => $.editor.locationCanvas.alignLeft), Icon: AlignStartVertical, edge: 'left' },
  { label: () => i18n.t(($) => $.editor.locationCanvas.alignTop), Icon: AlignStartHorizontal, edge: 'top' },
];
const distributeTools: { label: () => string; Icon: typeof AlignStartVertical; axis: DistributeAxis }[] = [
  { label: () => i18n.t(($) => $.editor.locationCanvas.distributeHorizontally), Icon: AlignHorizontalDistributeCenter, axis: 'horizontal' },
  { label: () => i18n.t(($) => $.editor.locationCanvas.distributeVertically), Icon: AlignVerticalDistributeCenter, axis: 'vertical' },
];

/** Which way an arrow key steps the selection: one grid cell, so the keyboard places a box exactly where a
 *  snapped drag would have. */
const NUDGES: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -CANVAS_GRID, y: 0 },
  ArrowRight: { x: CANVAS_GRID, y: 0 },
  ArrowUp: { x: 0, y: -CANVAS_GRID },
  ArrowDown: { x: 0, y: CANVAS_GRID },
};

/** The picker's shapes, drawn as what each one does to a line. */
const STYLE_ICONS: Record<ConnectionStyle, typeof Minus> = {
  straight: Minus,
  bezier: Spline,
  elbow: CornerDownRight,
};

/**
 * The window's power tools, gathered along its top: the layout commands, the finishing moves for a selection,
 * and the two switches and the picker the right-click menu also carries.
 *
 * Full screen only. Every control here reads and writes the same preference or the same world path the menu
 * does — the toolbar is a second place to reach them, never a second answer.
 */
const CanvasToolbar = ({
  arrangeLabel, onArrange, alignable, distributable, onAlign, onDistribute,
  snap, setSnap, gridVisible, setGridVisible, connectionStyle, setConnectionStyle,
  canUndo, canRedo, onUndo, onRedo,
}: {
  arrangeLabel: string;
  onArrange: () => void;
  alignable: boolean;
  distributable: boolean;
  onAlign: (edge: AlignEdge) => void;
  onDistribute: (axis: DistributeAxis) => void;
  snap: boolean;
  setSnap: (next: boolean) => void;
  gridVisible: boolean;
  setGridVisible: (next: boolean) => void;
  connectionStyle: ConnectionStyle;
  setConnectionStyle: (next: ConnectionStyle) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}) => {
  const { t } = useTranslation('editor');
  return (
  // Scrolls sideways rather than spilling off a narrow window: every tool stays reachable at any width, and
  // the row keeps its own height so the search box beneath it has a fixed place to sit. Centered, it keeps
  // the window's corner button and the window buttons clear on both sides. Centered on the header line at `md`.
  <Panel position="top-center" className="!m-2 md:!mt-[5px] max-w-[calc(100%-4.5rem-2*var(--window-buttons-width))] overflow-x-auto">
    <div
      role="toolbar"
      aria-label={t(($) => $.editor.locationCanvas.canvasTools)}
      className="flex w-max items-center gap-1 rounded-md border bg-card p-1 shadow-md"
    >
      <Tip tip={arrangeLabel} labelsChild={false}>
        <Button variant="ghost" size="sm" onClick={onArrange}>
          <LayoutGrid className="mr-1.5 h-4 w-4" />
          {arrangeLabel}
        </Button>
      </Tip>
      <Separator orientation="vertical" className="mx-0.5 h-6" />
      {alignTools.map(({ label, Icon, edge }) => (
        <Tip key={edge} tip={label()}>
          <Button
            variant="ghost" size="icon" className="h-8 w-8"
            disabled={!alignable} onClick={() => onAlign(edge)}
          >
            <Icon className="h-4 w-4" />
          </Button>
        </Tip>
      ))}
      {distributeTools.map(({ label, Icon, axis }) => (
        <Tip key={axis} tip={label()}>
          <Button
            variant="ghost" size="icon" className="h-8 w-8"
            disabled={!distributable} onClick={() => onDistribute(axis)}
          >
            <Icon className="h-4 w-4" />
          </Button>
        </Tip>
      ))}
      <Separator orientation="vertical" className="mx-0.5 h-6" />
      {/* Two switches rather than a choice between them: either can be had without the other. Plain pressed
          buttons rather than a multiple ToggleGroup, which is itself a toolbar and would nest one in this. */}
      {([
        { id: 'snap', label: t(($) => $.editor.locationCanvas.snapToGrid), Icon: Magnet, on: snap, set: setSnap },
        { id: 'grid', label: t(($) => $.editor.locationCanvas.showGrid), Icon: Grid2x2, on: gridVisible, set: setGridVisible },
      ] as const).map(({ id, label, Icon, on, set }) => (
        <Tip key={id} tip={label}>
          <Button
            variant={on ? 'secondary' : 'ghost'} size="icon" className="h-8 w-8"
            aria-pressed={on} onClick={() => set(!on)}
          >
            <Icon className="h-4 w-4" />
          </Button>
        </Tip>
      ))}
      <Separator orientation="vertical" className="mx-0.5 h-6" />
      <ToggleGroup
        type="single"
        className="h-8 gap-0.5 p-0.5"
        value={connectionStyle}
        aria-label={t(($) => $.editor.locationCanvas.connectionStyle)}
        // A single group clears its value when the active item is clicked again; the arrows always have some
        // shape, so an empty result is ignored rather than stored.
        onValueChange={(value) => { if (isConnectionStyle(value)) setConnectionStyle(value); }}
      >
        {CONNECTION_STYLES.map(({ value, label }) => {
          const Icon = STYLE_ICONS[value];
          return (
            <Tip key={value} tip={label}>
              <ToggleGroupItem value={value} className="h-7 px-2">
                <Icon className="h-4 w-4" />
              </ToggleGroupItem>
            </Tip>
          );
        })}
      </ToggleGroup>
      <Separator orientation="vertical" className="mx-0.5 h-6" />
      {/* The keyboard's own pair, made visible. Trailing the row rather than leading it: these walk back what
          every tool to their left just did, and an empty stack says so by greying out rather than vanishing. */}
      {([
        { id: 'undo', label: t(($) => $.editor.locationCanvas.undo), Icon: Undo2, can: canUndo, act: onUndo },
        { id: 'redo', label: t(($) => $.editor.locationCanvas.redo), Icon: Redo2, can: canRedo, act: onRedo },
      ] as const).map(({ id, label, Icon, can, act }) => (
        <Tip key={id} tip={label}>
          <Button
            variant="ghost" size="icon" className="h-8 w-8"
            disabled={!can} onClick={act}
          >
            <Icon className="h-4 w-4" />
          </Button>
        </Tip>
      ))}
    </div>
  </Panel>
  );
};

/**
 * Everything the canvas is *doing* rather than everything it knows: what the author has picked, and which
 * arrow's record is open. Held by the wrapper, because entering full screen re-mounts the surface into a
 * different parent — held here, both would be dropped on the way through, and the author would arrive at the
 * big canvas having lost the selection they went there to work on.
 */
interface CanvasSession {
  /** The nodes picked, read during a redraw — a ref so composing a selection never redraws the map. */
  selectedIdsRef: React.MutableRefObject<string[]>;
  /** The single selection last announced to the editor, so its prop coming back can't collapse a marquee. */
  lastSyncedRef: React.MutableRefObject<string | null>;
  /** What xyflow reports the selection to be. Not a plain write to the ref: a canvas being torn down reports
   *  an empty one on its way out, and taken at face value that is the trip to full screen deselecting
   *  everything the author went there to work on. */
  reportSelection: (ids: string[]) => void;
  /** The author has their hand on this canvas: whatever it reports from here is theirs, not teardown's. */
  wake: () => void;
  selectedConnectionId: string | null;
  setSelectedConnectionId: (id: string | null) => void;
}

type CanvasData = Pick<GameDataActions, 'setLocations' | 'setConnections'>
  & Pick<WorldSlices, 'locations' | 'connections'>
  & { placeholders: DerivedWorld['allPlaceholders']; placementLetters: DerivedWorld['placementLetters']; placeholderOwners: DerivedWorld['placeholderOwners'] }
  // The cast, for picking an entity on the full-screen canvas. A canvas without one has no entity card.
  & Partial<Pick<GameDataActions, 'updateEntity'> & Pick<WorldSlices, 'entities'>>
  // The Map Background's home. A canvas without one draws and offers none.
  & Partial<Pick<GameDataActions, 'updateWorldOverview' | 'addMedia'> & Pick<WorldSlices, 'worldOverview'>>;

export interface LocationCanvasInputs {
  data: CanvasData;
  preferences: {
    snap: ReturnType<typeof useCanvasSnap>;
    grid: ReturnType<typeof useCanvasGridVisible>;
    connectionStyle: ReturnType<typeof useCanvasConnectionStyle>;
  };
}

const CanvasInner = ({
  selectedId, onSelect, session, fullscreen, onToggleFullscreen, data, preferences, revealSelection, onSelectionRevealed,
  entityPick,
}: {
  selectedId: string | null;
  onSelect: (id: string) => void;
  session: CanvasSession;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  entityPick: EntityPick;
} & Pick<LocationCanvasInputs, 'data' | 'preferences'> & Pick<CanvasReveal, 'revealSelection' | 'onSelectionRevealed'>) => {
  const { t } = useTranslation('editor');
  const {
    locations, setLocations, connections, setConnections, placeholders, placementLetters, placeholderOwners,
    entities, updateEntity, worldOverview, updateWorldOverview, addMedia,
  } = data;
  const { pick: pickState, onPickChange: setPickState } = entityPick;
  // Full screen picks: the canvas is a read-only picker. Beside the panel it only shows a pick on show.
  const pickedEntity = pickState && (fullscreen || entityPick.shown)
    ? entities?.find((e) => e.id === pickState.entityId)
    : undefined;
  const picking = fullscreen && !!pickedEntity;
  const pickMode: PickMode = pickedEntity?.customPersona ? 'locations' : pickState?.mode ?? 'locations';
  // Routine mode draws the entity's routine in place of the Connections. A custom persona has no routine.
  const routineEntity = pickedEntity && pickMode === 'locations' && !pickedEntity.customPersona ? pickedEntity : undefined;
  const routineSelection = useRoutineSelection(routineEntity?.id ?? '');
  const { routineId: shownRoutineId, startId: routineStartId, rowId: routineRowId } = routineSelection;
  const routineAt = useMemo(
    () => ({ routineId: shownRoutineId, startId: routineStartId, rowId: routineRowId }),
    [shownRoutineId, routineStartId, routineRowId],
  );
  const placeGraph = useMemo(() => ({ locations, connections }), [locations, connections]);
  const routine = useMemo(
    () => (routineEntity ? routineView(routineEntity, routineAt, placeGraph) : null),
    [routineEntity, routineAt, placeGraph],
  );
  const marks = useMemo(
    () => (pickedEntity && !routine ? pickMarks(pickedEntity, locations, connections, !!pickState?.pickedPending) : null),
    [pickedEntity, routine, locations, connections, pickState?.pickedPending],
  );
  // Only the full-screen picker edits the routine on the map.
  const editingRoutine = !!routine && picking;
  const routineSources = useMemo(
    () => (routineEntity && editingRoutine ? routineDragSources(routineEntity, routineAt) : NO_SOURCES),
    [routineEntity, routineAt, editingRoutine],
  );
  const routineStatus = routineEntity ? routineMapStatus(routineEntity, routineAt) : null;
  const {
    selectedIdsRef, lastSyncedRef, reportSelection, wake, selectedConnectionId, setSelectedConnectionId,
  } = session;
  const store = useStoreApi();
  const { fitView, setCenter, getInternalNode, getZoom, screenToFlowPosition } = useReactFlow();
  const reduceMotion = usePrefersReducedMotion();
  const [snap, setSnap] = preferences.snap;
  const [gridVisible, setGridVisible] = preferences.grid;
  const [connectionStyle, setConnectionStyle] = preferences.connectionStyle;
  const mapBackground = useMapBackground({
    worldOverview: worldOverview ?? NO_OVERVIEW, updateWorldOverview: updateWorldOverview ?? IGNORE_OVERVIEW, addMedia: addMedia ?? IGNORE_OVERVIEW, locations,
  });
  // Authoring always shows slot 0, whatever its rule says.
  const mapPrimary = worldOverview ? mapImages(worldOverview)[0] : undefined;
  const [mapPanel, setMapPanel] = useState<MapBackgroundPanelMode | null>(null);
  // Adjust ends with the last image, and a picker never adjusts.
  const shownMapPanel = picking || (mapPanel === 'adjust' && !mapPrimary) ? null : mapPanel;
  const adjustingMap = shownMapPanel === 'adjust';
  // A picker and Adjust both hold the boxes still: no drag, Connection, selection or key moves.
  const boxesHeld = picking || adjustingMap;
  // What the next menu will be a menu of. Radix owns whether one is open and where; all this holds is which
  // target the right-click that is about to open it landed on.
  const [menuTarget, setMenuTarget] = useState<MenuTarget>({ kind: 'pane' });
  // The box the map has just traveled to, and the wait before it stops being marked.
  const [flashId, setFlashId] = useState<string | null>(null);
  const flashTimer = useRef<number | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Where the pointer last went down, which is what says whether the press that opened a menu had traveled.
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  // Set while a hold's own release is still to come: the click it raises belongs to the hold, not to the
  // location under it. Held as the listener itself so a hold that ends in a drag can take it back down.
  const swallowClickRef = useRef<((event: Event) => void) | null>(null);
  // Whether the canvas is the surface the author is working on, which is what its keys answer to.
  const activeRef = useRef(false);

  // Says what the menu about to open is a menu of, and lets the event travel on to the Radix trigger that
  // opens it. The menu belongs to a right-click that stayed put; a right-drag was a pan, and the platform
  // asks for a menu on its release too — that one is stopped here, so the trigger never hears it.
  const openMenu = useCallback((event: React.MouseEvent | MouseEvent, target: MenuTarget) => {
    if (!isStationaryClick(pointerDownRef.current, { x: event.clientX, y: event.clientY })) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    setMenuTarget(target);
  }, []);

  // Set while the frame is re-raising a right-click of its own, so that press is left alone the second time.
  const reraisingRef = useRef(false);

  /**
   * Right-clicking the open pane reaches the trigger already defaulted: the pane pans with the right button,
   * so xyflow answers every right-click over it by killing the browser's menu — and Radix, like every
   * composed handler, passes on an event something has already spoken for. The press is raised again from
   * the frame itself, which is the one the trigger is listening to, so the menu opens where it was asked for.
   */
  const reraiseForTrigger = (event: React.MouseEvent) => {
    if (reraisingRef.current) { reraisingRef.current = false; return; }
    // The chrome floating over the map — the toolbar, the search box, an arrow's panel — is not the map, and
    // a menu about how the map is drawn is not what a right-click there is asking for.
    if ((event.target as HTMLElement).closest?.('.react-flow__panel, input, textarea, [contenteditable]')) {
      event.preventDefault();
      return;
    }
    // A right-drag was a pan; the menu its release asks for is not one the author wanted.
    if (!isStationaryClick(pointerDownRef.current, { x: event.clientX, y: event.clientY })) return;
    if (!event.defaultPrevented) return;
    const frame = frameRef.current;
    if (!frame) return;
    reraisingRef.current = true;
    frame.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, clientX: event.clientX, clientY: event.clientY, button: 2,
    }));
  };

  // One reading of a location's name, for the map, the inspector's header and the search box alike: what the
  // author sees written on a box is what they search for and what an arrow's panel calls it.
  const resolveName = useCallback(
    (location: GameLocation) => labelPlaceholders(location.name, placeholders, { letters: placementLetters, owners: placeholderOwners }) || unnamedLocation(),
    [placeholders, placementLetters, placeholderOwners],
  );

  const nameOf = useCallback(
    (id: string) => {
      const found = locations.find((l) => l.id === id);
      return found ? resolveName(found) : unnamedLocation();
    },
    [locations, resolveName],
  );

  const map = useMemo(
    () => buildLocationCanvas(locations, connections, {
      resolveName,
      describeHint: (hint) => describePlaceholders(hint, placeholders),
    }),
    [locations, connections, resolveName, placeholders],
  );

  const entityLabel = useCallback(
    (entity: Entity) => labelPlaceholders(entity.name, placeholders, { letters: placementLetters, owners: placeholderOwners }),
    [placeholders, placementLetters, placeholderOwners],
  );
  // Beside the panel the routine is only shown, so its status names it and offers no edit.
  const statusLine = routineEntity && !picking
    ? routineShownStatus(routineEntity, routineAt, entityLabel(routineEntity))
    : routineStatus;

  const findLocations = useCallback(
    (query: string) => searchLocations(locations, query, { resolveName }),
    [locations, resolveName],
  );

  /**
   * Traveling to a location: the map centers on its box and the box is marked, because a map that simply
   * moved would leave the author reading every name in the middle of the pane to find the one they asked for.
   * The zoom is the author's own, only opened up far enough that the name they landed on can be read.
   */
  const revealLocation = useCallback((id: string) => {
    const node = getInternalNode(id);
    if (!node) return;
    const { x, y } = node.internals.positionAbsolute;
    // A box culled off screen was never measured, so its authored size stands in.
    setCenter(x + (node.measured.width ?? node.width ?? 0) / 2, y + (node.measured.height ?? node.height ?? 0) / 2, {
      zoom: Math.max(getZoom(), 0.8),
      duration: reduceMotion ? 0 : 400,
    });
    setFlashId(id);
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlashId(null), FLASH_MS);
  }, [getInternalNode, setCenter, getZoom, reduceMotion]);

  useEffect(() => () => { if (flashTimer.current) window.clearTimeout(flashTimer.current); }, []);

  // Selection follows the record, not the arrow: a flip rewrites the record's ends and swaps which arrows
  // exist, so the panel would close under the author's hand if it were pinned to an arrow's id.
  const selectedConnection = connections.find((c) => c.id === selectedConnectionId) ?? null;

  // The world's history holds the canvas's edits with every other edit; the canvas only reads its moves.
  const history = useWorldHistory();
  const { commitLocations, commitConnections } = useCanvasCommits({ locations, setLocations, connections, setConnections });

  const applyIntent = useCallback((intent: CanvasIntent | null, typedLeg?: LegKey) => {
    if (!intent) return;
    const key = typedLeg && intent.kind === 'update' ? hintKey(intent.connection.id, typedLeg) : undefined;
    commitConnections(applyCanvasIntent(connections, intent), key);
    if (intent.kind === 'add') setSelectedConnectionId(intent.connection.id); // a fresh one opens for annotation
    else if (intent.kind === 'remove') setSelectedConnectionId(null);
  }, [connections, commitConnections, setSelectedConnectionId]);

  // The leg whose arrow was clicked last, tied to its record so a later selection never inherits it.
  const [hintFocus, setHintFocus] = useState<TravelHintFocus & { connectionId: string } | null>(null);

  const [nodes, setNodes, onNodesChange] = useNodesState<LocationNodeType>([]);

  // What the toolbar and the keyboard act on. Read off the nodes rather than tracked beside them: every way a
  // selection can be composed — the marquee, a Shift-click, a hold, Ctrl+A — already lands there.
  const selectedIds = useMemo(() => nodes.filter((node) => node.selected).map((node) => node.id), [nodes]);

  const setSelection = useCallback((wanted: (id: string) => boolean) => {
    setNodes((current) => {
      selectedIdsRef.current = current.filter((n) => wanted(n.id)).map((n) => n.id);
      return current.map((n) => ({ ...n, selected: wanted(n.id) }));
    });
  }, [setNodes, selectedIdsRef]);

  // A location selected outside the canvas becomes its whole selection; one made here is already on the nodes.
  // The editor closing its detail panel clears `selectedId`, which is not the author letting go of the
  // location on the map: a finger has no hover, so the selection is what keeps its implicit arrows drawn.
  // A location the selection already holds, such as one an undo reveals, keeps the whole selection.
  useEffect(() => {
    if (selectedId === lastSyncedRef.current) return;
    lastSyncedRef.current = selectedId;
    if (selectedId !== null && !selectedIdsRef.current.includes(selectedId)) setSelection((id) => id === selectedId);
  }, [selectedId, setSelection, lastSyncedRef, selectedIdsRef]);

  // The mapper owns what is on the map; xyflow owns only the in-flight drag, so a world edit anywhere
  // (a rename, a new Connection, a deletion) redraws from the world rather than from stale canvas state.
  useEffect(() => {
    setNodes(map.nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: node.position,
      // Nested but not `extent: 'parent'`-clamped: a group is sized *from* its children, so clamping them to
      // its current edge would mean a box that can never grow and sub-locations that can barely be moved.
      ...(node.parentId ? { parentId: node.parentId } : {}),
      width: node.width,
      height: node.height,
      // Spelled out rather than passed through: a fresh literal is what satisfies xyflow's indexable data.
      data: { label: node.data.label, isStarting: node.data.isStarting, unreachable: node.data.unreachable },
      // A redraw is not a deselection: every node the author had picked comes back picked.
      selected: selectedIdsRef.current.includes(node.id),
    })));
  }, [map, setNodes, selectedIdsRef]);

  // Restores an undone edit's whole selection; the first id is marked synced so its prop can't collapse the rest.
  useEffect(() => {
    if (!revealSelection) return;
    const { ids } = revealSelection;
    lastSyncedRef.current = ids[0] ?? null;
    setSelection((id) => ids.includes(id));
    onSelectionRevealed?.();
  }, [revealSelection, onSelectionRevealed, setSelection, lastSyncedRef]);

  // Implicit arrows belong to the locations the author is looking at: the hovered one and the selected ones,
  // and none while a drag is in flight. The hover outlives the pointer by a beat, so the pointer can cross
  // the gap to a dashed arrow without the arrow leaving.
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const hoverTimer = useRef<number | null>(null);
  const cancelHoverClear = useCallback(() => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
  }, []);
  const hoverOn = useCallback((id: string) => {
    cancelHoverClear();
    setHoveredId(id);
  }, [cancelHoverClear]);
  const hoverOff = useCallback(() => {
    cancelHoverClear();
    hoverTimer.current = window.setTimeout(() => setHoveredId(null), HOVER_GRACE_MS);
  }, [cancelHoverClear]);
  // Clicking a dashed arrow removes it, and its pointer-leave never comes.
  const hoverEnd = useCallback(() => {
    cancelHoverClear();
    setHoveredId(null);
  }, [cancelHoverClear]);
  useEffect(() => cancelHoverClear, [cancelHoverClear]);

  // A node change on every drag frame rebuilds `selectedIds`; the focus keeps its identity until it differs.
  const focusRef = useRef<string[]>([]);
  const focus = useMemo(() => {
    // A picker draws no Connections, so it shows no implicit arrow to draw one from.
    const next = picking ? [] : canvasFocus({ hovered: hoveredId, selected: selectedIds, dragging });
    const last = focusRef.current;
    if (next.length === last.length && next.every((id, i) => id === last[i])) return last;
    focusRef.current = next;
    return next;
  }, [hoveredId, selectedIds, dragging, picking]);

  const implicitEdges = useMemo(
    () => implicitCanvasEdges(locations, connections, focus),
    [locations, connections, focus],
  );

  const edges = useMemo(
    () => (routine
      ? routine.lines.map(routineFlowEdge)
      : [...map.edges, ...implicitEdges].map(
        (edge) => toFlowEdge(edge, connectionStyle, { selected: edge.connectionId === selectedConnectionId }),
      )),
    [routine, map, implicitEdges, selectedConnectionId, connectionStyle],
  );

  // A dashed arrow is a click away from being authored; a solid one opens the record it came from.
  const handleEdgeClick = useCallback((_: unknown, edge: Edge) => {
    const clicked = implicitEdges.find((e) => e.id === edge.id) ?? map.edges.find((e) => e.id === edge.id);
    if (!clicked) return;
    if (!clicked.connectionId) {
      hoverEnd();
      applyIntent(connectIntent(clicked.source, clicked.target, connections));
      return;
    }
    setSelectedConnectionId(clicked.connectionId);
    const { connectionId, leg } = clicked;
    if (leg) setHintFocus((last) => ({ connectionId, leg, nonce: (last?.nonce ?? 0) + 1 }));
  }, [map, implicitEdges, connections, applyIntent, setSelectedConnectionId, hoverEnd]);

  const [dropInto, setDropInto] = useState<DropTarget>(IDLE);

  /**
   * The leaf a drag is resting on, once it has rested long enough. A childless location is a name rather than
   * a container, so it takes a drop only on purpose — the wait is what tells "dropping this in here" apart
   * from "on my way past". Moving to another leaf, or off every leaf, disarms at once.
   *
   * The clock lives here and nowhere near the drop logic: which leaf is armed is all the rules need to know.
   */
  const [armedLeaf, setArmedLeaf] = useState<string | null>(null);
  const dwellRef = useRef<{ over: string | null; timer: number | null }>({ over: null, timer: null });
  const dwellOn = useCallback((candidate: string | null) => {
    const dwell = dwellRef.current;
    if (dwell.over === candidate) return;
    if (dwell.timer) window.clearTimeout(dwell.timer);
    dwell.over = candidate;
    setArmedLeaf(null);
    dwell.timer = candidate === null
      ? null
      : window.setTimeout(() => setArmedLeaf(candidate), NEST_DWELL_MS);
  }, []);
  useEffect(() => () => { if (dwellRef.current.timer) window.clearTimeout(dwellRef.current.timer); }, []);

  // The drag asks for the drops it would make, on every frame — so the boxes an author watched light up are
  // the boxes the drop then commits to, from the one answer rather than from two that agree by inspection.
  // A selection is judged a location at a time here exactly as it is on release, so a gesture carrying one
  // location into a box and another out of one says both things at once.
  /** The map measured once at drag start; every frame and the release judge against it. The ref outlives the
   *  frames without re-rendering, and `sessionFor` covers a frame arriving with no start seen. */
  const dragSessionRef = useRef<CanvasDragSession | null>(null);
  const sessionFor = useCallback(
    () => dragSessionRef.current ?? beginCanvasDrag(locations),
    [locations],
  );
  const handleDragStart = useCallback(() => {
    dragSessionRef.current = beginCanvasDrag(locations);
    setDragging(true);
  }, [locations]);

  /** What the nodes a drag is carrying are asking the world to become — the one answer the highlight is drawn
   *  from and the drop is committed from, so the boxes an author watched light up are the boxes they get. */
  const dropsFor = useCallback((session: CanvasDragSession, moved: Node[]) => multiDropIntents(
    session, moved.map((n) => ({ id: n.id, position: n.position })), armedLeaf,
  ), [armedLeaf]);

  const handleDrag = useCallback((_: unknown, node: Node, dragged: Node[]) => {
    const session = sessionFor();
    const moved = dragged.length ? dragged : [node];
    // The leaf under the node the author is actually holding, never one traveling with it.
    dwellOn(leafTarget(session, node.id, node.position, moved.map((n) => n.id)));
    const drops = dropsFor(session, moved);
    const next: DropTarget = {
      active: true,
      into: drops.map((drop) => drop.parentId).filter((id): id is string => id !== null),
      toTopLevel: drops.some((drop) => drop.kind === 'reparent' && drop.parentId === null),
    };
    // Every group frame reads this context, so a frame that lands on the same target must not replace it.
    setDropInto((prev) => (sameDropTarget(prev, next) ? prev : next));
  }, [sessionFor, dropsFor, dwellOn]);

  // A drag either moves a location or changes what holds it, and where it came to rest decides which — so
  // there is one gesture to learn, and the map edits the world's shape rather than only its arrangement.
  // A whole selection dragged at once is that one gesture, made of every node it carried.
  const handleDragStop = useCallback((_: unknown, node: Node, dragged: Node[]) => {
    setDropInto(IDLE);
    setDragging(false);
    const session = sessionFor();
    dragSessionRef.current = null;
    const drops = dropsFor(session, dragged.length ? dragged : [node]);
    dwellOn(null);
    // One edit however many locations the armed leaf just came to hold, so one press puts them all back.
    if (drops.length) commitLocations(applyCanvasDrops(locations, drops));
  }, [locations, sessionFor, commitLocations, dropsFor, dwellOn]);

  // Reported by xyflow rather than tracked by us: the marquee and Shift-click both land here, so one reading
  // covers every way a selection can be composed.
  /** An armed leaf is where the drop goes, so no box behind it claims the same drop at the same time. */
  const dropHighlight = useMemo<DropTarget>(
    () => (armedLeaf ? { active: dropInto.active, into: [], toTopLevel: false } : dropInto),
    [dropInto, armedLeaf],
  );

  const handleSelectionChange = useCallback(({ nodes: picked }: { nodes: Node[] }) => {
    reportSelection(picked.map((n) => n.id));
  }, [reportSelection]);

  /**
   * Which box the toolbar's Auto Arrange lays out: the selected group itself where the author picked one, the
   * group holding whatever they picked otherwise, and every group at once when nothing is picked at all — the
   * canvas background's own command, reached without having to clear the selection to find it.
   */
  const arrangeScope = (): string | null | undefined => {
    const picked = selectedIds[0];
    if (!picked) return undefined;
    if (locations.some((l) => holderOf(locations, l) === picked)) return picked;
    const location = locations.find((l) => l.id === picked);
    return location ? holderOf(locations, location) : undefined;
  };

  const arrangeFromToolbar = () => {
    const scope = arrangeScope();
    commitLocations(scope === undefined
      ? autoArrangeAll(locations, connections)
      : autoArrange(locations, connections, scope));
  };

  // Each of these is asked for on a selection that may turn out to have nothing to do — two boxes one of which
  // carries the other is one box to line up. A command that moved nothing is not a step to take back, so the
  // world it hands back untouched is left alone rather than pushed onto the stack as a press that does nothing.
  const commitIfMoved = useCallback((next: GameLocation[], key?: StepKey) => {
    if (next !== locations) commitLocations(next, key);
  }, [commitLocations, locations]);

  const alignSelection = useCallback((edge: AlignEdge) => {
    commitIfMoved(alignLocations(locations, selectedIds, edge));
  }, [commitIfMoved, locations, selectedIds]);

  const distributeSelection = useCallback((axis: DistributeAxis) => {
    commitIfMoved(distributeLocations(locations, selectedIds, axis));
  }, [commitIfMoved, locations, selectedIds]);

  /**
   * The keyboard's own drag: the selection stepped one grid cell. A run of presses is one edit to take back
   * rather than one per press — keyed by what is being moved, so picking something else starts a fresh step.
   */
  const nudgeSelection = useCallback((delta: { x: number; y: number }) => {
    commitIfMoved(nudgeLocations(locations, selectedIds, delta), nudgeKey(selectedIds));
  }, [commitIfMoved, locations, selectedIds]);

  /** The map framed on what the author is working on, or on the whole world when they are working on none of
   *  it. Zoom is capped: three boxes filling the window tell an author less than three boxes in their place. */
  const zoomToSelection = useCallback(() => {
    const duration = reduceMotion ? 0 : 300;
    if (!selectedIds.length) return void fitView({ duration });
    fitView({ nodes: selectedIds.map((id) => ({ id })), padding: 0.3, maxZoom: 1.5, duration });
  }, [fitView, selectedIds, reduceMotion]);

  /**
   * The canvas's keys, live while it is the surface being worked on — the last pointer press decides that,
   * since the pane itself takes no focus. Typing into the Connection inspector is not the canvas's keyboard.
   */
  useEffect(() => {
    // The toolbar's own picker walks its options with the arrows, so a press that lands there is the toolbar's
    // rather than the map's — stepping the selection under the author at the same time is two things per press.
    // Undo and the rest still answer: only the keys the chrome itself uses are handed over.
    const inChrome = (target: EventTarget | null) =>
      !!(target as HTMLElement | null)?.closest?.('[role="toolbar"]');
    const trackPointer = (event: PointerEvent) => {
      // The context menu portals out of the frame, but pressing its items is working on the map — without
      // this, picking Auto Arrange deadens the very next Ctrl+Z.
      const target = event.target as globalThis.Node;
      activeRef.current = !!frameRef.current?.contains(target) || !!menuRef.current?.contains(target);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (picking || !activeRef.current || isEditableTarget(event.target)) return;
      // Adjusting the map holds the boxes still from the keys too; Ctrl+A stays the canvas's, selecting nothing.
      if (adjustingMap) {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') event.preventDefault();
        return;
      }
      // In full screen, Escape is the way out of the window — a keypress meaning "leave" must not also empty
      // the selection the author is taking back to the pane with them.
      const nudge = NUDGES[event.key];
      if (event.key === 'Escape') { if (!fullscreen) setSelection(() => false); }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        setSelection(() => true);
      } else if (event.ctrlKey || event.metaKey || event.altKey) {
        // Every other chord belongs to the browser or the app around the map, not to the map.
      } else if (nudge && !inChrome(event.target)) {
        event.preventDefault(); // the arrows would otherwise scroll whatever the canvas is sitting in
        nudgeSelection(nudge);
      } else if (event.key.toLowerCase() === 'f') {
        event.preventDefault();
        zoomToSelection();
      }
    };
    document.addEventListener('pointerdown', trackPointer, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', trackPointer, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [setSelection, fullscreen, nudgeSelection, zoomToSelection, picking, adjustingMap]);

  // Picking starts from a clean canvas: nothing selected, no Connection open.
  useEffect(() => {
    if (!picking) return;
    setSelection(() => false);
    setSelectedConnectionId(null);
  }, [picking, setSelection, setSelectedConnectionId]);

  // Escape leaves picking before the window hears it, so a second Escape leaves full screen. An open list
  // in the card takes its own Escape first.
  useEffect(() => {
    if (!picking) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if ((event.target as HTMLElement | null)?.closest?.('[role="listbox"]')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setPickState(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [picking, setPickState]);

  // One Step per map edit of a routine, so each click or drag undoes on its own.
  const applyRoutineEdit = (edit: RoutineMapEdit) => {
    if (updateEntity) void history.batch(edit.label, () => updateEntity(edit.entity));
  };
  const routineDrag = (from: string, to: string) => (routineEntity
    ? routineMapDrag(routineEntity, routineAt, from, to, placeGraph)
    : null);

  // A canvas click on a location toggles it for the picked entity. A drag that ends on the box was a pan.
  const togglePicked = (event: React.MouseEvent, locationId: string) => {
    if (!pickedEntity || !updateEntity) return;
    if (!isStationaryClick(pointerDownRef.current, { x: event.clientX, y: event.clientY })) return;
    if (routineEntity) {
      const edit = routineMapClick(routineEntity, routineAt, locationId, placeGraph);
      if (edit) applyRoutineEdit(edit);
      return;
    }
    // Keyed by the location, so each click is its own Step rather than a typing run on the entity.
    history.keyNext({
      slice: 'entities', id: pickedEntity.id, field: pickMode, ids: [locationId],
    });
    updateEntity(togglePick(pickedEntity, pickMode, locationId));
  };

  /**
   * Composing a selection on a touch screen. Shift and Ctrl are what a mouse adds a location to a selection
   * with, and a small screen has neither — so a finger held still on a box does the same job, and the tap
   * that would otherwise open the location's editor is swallowed on the way out. Moving the finger is a drag
   * or a pan and cancels the hold, so nothing is toggled by a gesture that was going somewhere.
   */
  const holdToToggle = (overNode: Element, event: React.PointerEvent) => {
    const id = overNode.getAttribute('data-id');
    const from = { x: event.clientX, y: event.clientY };
    const done = () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', moved);
      window.removeEventListener('pointerup', done);
      window.removeEventListener('pointercancel', done);
    };
    const moved = (at: PointerEvent) => {
      if (!isStationaryClick(from, { x: at.clientX, y: at.clientY }, TOUCH_SLOP)) done();
    };
    const timer = window.setTimeout(() => {
      done();
      if (!id) return;
      const picked = new Set(selectedIdsRef.current);
      if (!picked.delete(id)) picked.add(id);
      setSelection((candidate) => picked.has(candidate));
      // Stopped on the way in, before React hands it to anything: the canvas and xyflow both read a tap on a
      // box as "this location alone", which is exactly the selection the hold just composed.
      swallowClickRef.current = (click: Event) => { click.stopPropagation(); click.preventDefault(); };
      frameRef.current?.addEventListener('click', swallowClickRef.current, { capture: true, once: true });
    }, LONG_PRESS_MS);
    window.addEventListener('pointermove', moved);
    window.addEventListener('pointerup', done);
    window.addEventListener('pointercancel', done);
  };

  /**
   * A pan that began over a location. xyflow listens for one on the pane, which sits *behind* the boxes, so
   * a press that started on a box never reaches it — and the map would refuse to move under exactly the
   * places an author is looking at. The gesture is the same one, driven from here.
   */
  const handlePointerDown = (event: React.PointerEvent) => {
    pointerDownRef.current = { x: event.clientX, y: event.clientY };
    wake();
    // A hold whose release never raised a click leaves one of these behind; the next press is where it goes.
    if (swallowClickRef.current) {
      frameRef.current?.removeEventListener('click', swallowClickRef.current, { capture: true });
      swallowClickRef.current = null;
    }
    // A picker's boxes don't hold the pan back, so xyflow pans from them with every button on its own.
    if (picking) return;
    const overNode = (event.target as HTMLElement).closest?.('.react-flow__node');
    if (overNode && event.pointerType === 'touch') holdToToggle(overNode, event);
    if (!overNode || (event.button !== 1 && event.button !== 2)) return;
    event.preventDefault();
    let last = { x: event.clientX, y: event.clientY };
    const pan = (moved: PointerEvent) => {
      store.getState().panBy({ x: moved.clientX - last.x, y: moved.clientY - last.y });
      last = { x: moved.clientX, y: moved.clientY };
    };
    const release = () => {
      window.removeEventListener('pointermove', pan);
      window.removeEventListener('pointerup', release);
    };
    window.addEventListener('pointermove', pan);
    window.addEventListener('pointerup', release);
  };

  const menuTargetFor = (id: string): MenuTarget => {
    const picked = selectedIdsRef.current;
    return picked.length > 1 && picked.includes(id) ? { kind: 'selection' } : { kind: 'node', id };
  };

  /**
   * What the menu offers for what it was opened on. Auto Arrange is offered on a box that holds something —
   * a leaf has nothing to lay out — and its recursive form on open canvas, which is the top level's own row.
   * Each writes the world once, so the arrangement is one edit rather than one per location moved.
   */
  const menuActions = (target: MenuTarget): CanvasMenuItem[] => {
    if (target.kind === 'node') {
      const items: CanvasMenuItem[] = [{
        label: t(($) => $.editor.locationCanvas.editLocation),
        icon: Pencil,
        onSelect: () => {
          setSelection((id) => id === target.id);
          lastSyncedRef.current = target.id;
          onSelect(target.id);
        },
      }];
      if (locations.some((l) => holderOf(locations, l) === target.id)) {
        items.push({
          label: t(($) => $.editor.locationCanvas.autoArrange),
          // Both Auto Arrange rows share the toolbar's own arrangement icon.
          icon: LayoutGrid,
          onSelect: () => commitLocations(autoArrange(locations, connections, target.id)),
        });
      }
      return items;
    }
    if (target.kind === 'selection') {
      // The same finishing moves the toolbar carries, offered where the selection itself was right-clicked.
      // An even spacing needs three boxes to mean anything, so below that it is not offered at all.
      return [
        ...alignTools.map(({ label, edge, Icon }) => ({ label: label(), icon: Icon, onSelect: () => alignSelection(edge) })),
        ...(selectedIds.length > 2
          ? distributeTools.map(({ label, axis, Icon }) => (
            { label: label(), icon: Icon, onSelect: () => distributeSelection(axis) }
          ))
          : []),
        { label: t(($) => $.editor.locationCanvas.clearSelection), icon: X, onSelect: () => setSelection(() => false) },
      ];
    }
    return [
      { label: t(($) => $.editor.locationCanvas.selectAllLocations), icon: SquareCheck, onSelect: () => setSelection(() => true) },
      {
        label: t(($) => $.editor.locationCanvas.autoArrangeAll),
        icon: LayoutGrid,
        onSelect: () => commitLocations(autoArrangeAll(locations, connections)),
      },
      ...(updateWorldOverview
        ? [{
          label: mapPrimary ? t(($) => $.editor.locationCanvas.replaceBackgroundImage) : t(($) => $.editor.locationCanvas.setBackgroundImage),
          icon: ImagePlus,
          onSelect: () => setMapPanel('set'),
        }]
        : []),
    ];
  };

  /** The canvas's view in canvas units, which a first image covers when there are no locations. */
  const visibleArea = () => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect?.width) return null;
    const a = screenToFlowPosition({ x: rect.left, y: rect.top });
    const b = screenToFlowPosition({ x: rect.right, y: rect.bottom });
    return { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y };
  };

  const mapBackgroundRows: CanvasMenuItem[] = mapPrimary && !picking
    ? [{ label: t(($) => $.editor.locationCanvas.adjustBackground), checked: adjustingMap, onSelect: () => setMapPanel(adjustingMap ? null : 'adjust') }]
    : [];

  return (
    // The frame is the menu's trigger, so the browser's own menu never opens over the canvas — Radix takes
    // every right-click the pane, a node or the selection did not already stop as a pan's release.
    <ContextMenu>
    <ContextMenuTrigger asChild disabled={picking}>
    <div
      ref={frameRef}
      // Programmatically focusable but out of the Tab order, exactly as the pane itself is: the map takes no
      // focus of its own, but the frame is somewhere real for the menu to hand focus back to on close.
      tabIndex={-1}
      className="relative h-full w-full"
      onPointerDownCapture={handlePointerDown}
      // A picker has no menu, and the browser's own stays shut too.
      onContextMenu={picking ? (event) => event.preventDefault() : reraiseForTrigger}
    >
      <DropTargetContext.Provider value={dropHighlight}>
      <ArmedLeafContext.Provider value={armedLeaf}>
      <FlashContext.Provider value={flashId}>
      <PickMarkContext.Provider value={marks}>
      <RoutineMarkContext.Provider value={routine?.marks ?? null}>
      <RoutineSourceContext.Provider value={routineSources}>
      <ReactFlow<LocationNodeType, Edge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStart={handleDragStart}
        onNodeDrag={handleDrag}
        onNodeDragStop={handleDragStop}
        onNodeClick={(event, node) => {
          if (picking) return togglePicked(event, node.id);
          setSelectedConnectionId(null);
          // The editor tracks the last node clicked; announcing it here is what keeps the prop coming back
          // from collapsing a multi-selection this click may have just added to.
          lastSyncedRef.current = node.id;
          onSelect(node.id);
        }}
        onSelectionChange={handleSelectionChange}
        onEdgeClick={picking ? undefined : handleEdgeClick}
        // A picker is read-only: no drag, nesting, Connection or selection, and a drag with any button pans.
        // Adjusting the map holds the boxes still the same way, so every left press goes to the map.
        nodesDraggable={!boxesHeld}
        // A selected Wander or Patrol row draws from its own places' grips.
        nodesConnectable={!boxesHeld || routineSources.size > 0}
        elementsSelectable={!boxesHeld}
        edgesFocusable={!picking}
        onNodeMouseEnter={(_, node) => hoverOn(node.id)}
        onNodeMouseLeave={hoverOff}
        onEdgeMouseEnter={cancelHoverClear}
        onEdgeMouseLeave={hoverOff}
        // A big map holds far more than the pane shows, and a box off screen costs a render for nothing.
        onlyRenderVisibleElements
        onPaneClick={() => setSelectedConnectionId(null)}
        onPaneContextMenu={(e) => openMenu(e, { kind: 'pane' })}
        onNodeContextMenu={(e, node) => openMenu(e, menuTargetFor(node.id))}
        onSelectionContextMenu={(e) => openMenu(e, { kind: 'selection' })}
        // Node-editor controls: left-drag draws a marquee over the pane and moves a node on a node, the other
        // two buttons pan, and Shift or Ctrl composes a selection a node at a time.
        panOnDrag={picking ? [0, 1, 2] : [1, 2]}
        selectionOnDrag={!boxesHeld}
        selectionKeyCode={null}
        // eslint-disable-next-line i18next/no-literal-string -- keyboard key names
        multiSelectionKeyCode={picking ? null : ['Shift', 'Control', 'Meta']}
        // Snapping applies to the drag itself, so what the author sees land is exactly what is stored.
        snapToGrid={snap}
        snapGrid={[CANVAS_GRID, CANVAS_GRID]}
        onConnect={({ source, target }) => {
          if (!editingRoutine) { applyIntent(connectIntent(source, target, connections)); return; }
          const edit = routineDrag(source, target);
          if (edit) applyRoutineEdit(edit);
        }}
        // The same rule the gesture obeys, so a drag onto a pair that already has a record reads as
        // refused while it is being drawn rather than landing and doing nothing.
        isValidConnection={({ source, target }) => (editingRoutine ? !!routineDrag(source, target) : !!connectIntent(source, target, connections))}
        // eslint-disable-next-line i18next/no-literal-string -- a theme token color, not text
        connectionLineStyle={{ stroke: 'hsl(var(--primary))', strokeWidth: 2 }}
        deleteKeyCode={null}
        // Under the zoom controls rather than alone in the far corner, where a lone bit of text on open canvas
        // reads as something to press.
        attributionPosition="bottom-left"
        minZoom={0.2}
        fitView
        // Routine lines draw at full strength; the fade is for the Connections behind a pick.
        className={cn('h-full w-full', pickedEntity && !routine && 'canvas-picking', adjustingMap && 'canvas-adjusting')}
        // A press or pan on the map keeps the selected routine row.
        {...{ [KEEPS_ROUTINE_SELECTION]: routine ? '' : undefined }}
      >
        {/* The dots mark the grid's own intersections; hiding it keeps the pane's color and drops the pattern. */}
        {/* eslint-disable-next-line i18next/no-literal-string -- theme token colors, not text */}
        <Background className="!bg-background" color={gridVisible ? 'hsl(var(--border))' : 'transparent'} gap={CANVAS_GRID} />
        {mapPrimary && mapBackground.background && (
          <MapBackgroundLayer
            src={mapPrimary.data}
            frame={mapBackground.background.frame}
            opacity={mapBackground.background.opacity}
            adjust={adjustingMap ? { onCommit: (frame, gesture) => void mapBackground.setFrame(frame, mapStepLabel(gesture)) } : undefined}
          />
        )}
        {/* The embedded canvas's whole chrome: the zoom controls, and the way to the big one. Everything
            heavier belongs to full screen, so the quick view stays a view. */}
        <CanvasControls>
          {!fullscreen && (
            <CanvasControlButton tip={t(($) => $.editor.locationCanvas.editFullScreen)} onClick={onToggleFullscreen}>
              <Maximize2 />
            </CanvasControlButton>
          )}
        </CanvasControls>
        <TopLevelDrop />
        {/* In the toolbar's place, which picking hides. Clear of the entity card on the right. */}
        {statusLine && (
          <Panel
            position="top-center"
            className={cn('!m-2 md:!mt-[5px] max-md:max-w-[calc(100%-1rem)]', picking ? 'max-w-[min(36rem,calc(100%-30rem))]' : 'max-w-[min(36rem,calc(100%-1rem))]')}
          >
            <p data-testid="routine-status" role="status" className="rounded-md border bg-card px-3 py-1.5 text-center text-label shadow-md">
              {statusLine.row && <strong className="block font-semibold">{statusLine.row}</strong>}
              {statusLine.text}
            </p>
          </Panel>
        )}
        {/* The window's own orientation aids and power tools. The pane is a view of a map the author can
            already take in; these are for the map that has grown past it. */}
        {fullscreen && !picking && (
          <CanvasToolbar
            arrangeLabel={arrangeScope() === undefined ? t(($) => $.editor.locationCanvas.autoArrangeAll) : t(($) => $.editor.locationCanvas.autoArrange)}
            onArrange={arrangeFromToolbar}
            alignable={selectedIds.length > 1}
            distributable={selectedIds.length > 2}
            onAlign={alignSelection}
            onDistribute={distributeSelection}
            snap={snap}
            setSnap={setSnap}
            gridVisible={gridVisible}
            setGridVisible={setGridVisible}
            connectionStyle={connectionStyle}
            setConnectionStyle={setConnectionStyle}
            canUndo={history.canUndo}
            canRedo={history.canRedo}
            onUndo={history.undo}
            onRedo={history.redo}
          />
        )}
        {fullscreen && <LocationSearch find={findLocations} onPick={revealLocation} />}
        {fullscreen && (
          <CanvasMiniMap
            onNavigate={(at) => setCenter(at.x, at.y, { duration: reduceMotion ? 0 : 200 })}
          />
        )}
        {(routine || marks) && (
          <CanvasKey entries={routine ? routineKeyEntries(routine) : pickKeyEntries(marks ?? new Map())} />
        )}
        {/* One column on the right: an open Connection above the entity card, so neither covers the other.
            Below the toolbar and the search box on a narrow window. */}
        {((selectedConnection && !picking) || (fullscreen && entities && updateEntity) || shownMapPanel) && (
          <Panel
            position="top-right"
            // A press on the editor's own blank space clears the selected routine row, as on the Routine tab.
            {...{ [CLEARS_ROUTINE_SELECTION]: '' }}
            // Full screen drops the column under the window's corner button.
            // The Routine editor needs the width of its day strip.
            className={cn('!m-2 flex max-h-[calc(100%-1rem)] flex-col gap-2 overflow-y-auto', routine && picking ? 'w-[27rem] max-w-[calc(100%-1rem)]' : 'w-72', fullscreen && 'sm:!mt-10 sm:max-h-[calc(100%-3rem)] md:!mt-[calc(var(--header-line)+0.5rem)] md:max-h-[calc(100%-var(--header-line)-1rem)] max-sm:!mt-28 max-sm:max-h-[40%]')}
          >
            {shownMapPanel && worldOverview && (
              <MapBackgroundPanel
                mode={shownMapPanel}
                overview={worldOverview}
                placeholders={placeholders}
                opacity={mapBackground.background?.opacity ?? 1}
                onImagesChange={(images) => {
                  // A first image goes straight to Adjust, where it can be placed.
                  if (!mapPrimary && images.some((img) => img.data)) setMapPanel('adjust');
                  void mapBackground.setGallery(images, visibleArea());
                }}
                onOpacity={mapBackground.setOpacity}
                onRemove={() => void mapBackground.removePrimary()}
                onClose={() => setMapPanel(null)}
              />
            )}
            {selectedConnection && !picking && (
              <ConnectionInspector
                connection={selectedConnection}
                focus={hintFocus?.connectionId === selectedConnection.id ? hintFocus : null}
                nameOf={nameOf}
                placeholders={placeholders}
                onIntent={applyIntent}
                onClose={() => setSelectedConnectionId(null)}
              />
            )}
            {fullscreen && entities && updateEntity && (
              <EntityPickCard
                entities={entities}
                entityLabel={entityLabel}
                picking={pickedEntity && pickState ? { ...pickState, mode: pickMode } : null}
                onPickingChange={setPickState}
                onChange={updateEntity}
              />
            )}
          </Panel>
        )}
      </ReactFlow>
      </RoutineSourceContext.Provider>
      </RoutineMarkContext.Provider>
      </PickMarkContext.Provider>
      </FlashContext.Provider>
      </ArmedLeafContext.Provider>
      </DropTargetContext.Provider>
    </div>
    </ContextMenuTrigger>
    <CanvasMenu
      menuRef={menuRef}
      frameRef={frameRef}
      sections={canvasMenuSections(
        { canUndo: history.canUndo, canRedo: history.canRedo, snap, gridVisible, connectionStyle },
        {
          undo: history.undo,
          redo: history.redo,
          setSnap,
          setGridVisible,
          setConnectionStyle,
        },
        menuActions(menuTarget),
        mapBackgroundRows,
      )}
    />
    </ContextMenu>
  );
};

/** A request from the editor to select a connection, or to drop the selection when that connection is gone. */
export interface ConnectionReveal {
  id: string;
  gone?: boolean;
}

/** A request from the editor to make these locations the canvas's whole selection, as an undo restores it. */
export interface SelectionReveal {
  ids: readonly string[];
}

interface CanvasReveal {
  revealConnection?: ConnectionReveal | null;
  /** Called once the canvas has taken the request, so a later mount does not take it again. */
  onConnectionRevealed?: () => void;
  revealSelection?: SelectionReveal | null;
  onSelectionRevealed?: () => void;
  /** Every selection the canvas reports, so the editor knows the whole of it. */
  onSelectionChange?: (ids: string[]) => void;
}

/** Embedded and fullscreen canvas with caller-owned data and preferences. It records into the world history
 *  above it, so a caller with a world of its own provides one. */
export const LocationCanvasWorkspace = (props: LocationCanvasInputs & CanvasReveal & {
  selectedId: string | null; onSelect: (id: string) => void;
  /** The host's entity pick. Without one the canvas keeps its own, which nothing beside it shows. */
  entityPick?: EntityPick;
}) => {
  const { t } = useTranslation('editor');
  const [ownPick, setOwnPick] = useState<PickState | null>(null);
  const ownEntityPick = useMemo<EntityPick>(() => ({ pick: ownPick, onPickChange: setOwnPick, shown: false }), [ownPick]);
  const entityPick = props.entityPick ?? ownEntityPick;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const morph = useMorphFullscreen(hostRef);
  const onFullscreenChange = entityPick.onFullscreenChange;
  useEffect(() => {
    onFullscreenChange?.(morph.contentInOverlay);
  }, [onFullscreenChange, morph.contentInOverlay]);
  // A canvas that unmounts in full screen has closed it.
  useEffect(() => () => onFullscreenChange?.(false), [onFullscreenChange]);
  const selectedIdsRef = useRef<string[]>(props.selectedId ? [props.selectedId] : []);
  const lastSyncedRef = useRef<string | null>(props.selectedId);
  const { revealConnection, onConnectionRevealed } = props;
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  useEffect(() => {
    if (!revealConnection) return;
    const { id, gone } = revealConnection;
    // A removed connection drops the selection only when it is the open one.
    setSelectedConnectionId((open) => {
      if (!gone) return id;
      return open === id ? null : open;
    });
    onConnectionRevealed?.();
  }, [revealConnection, onConnectionRevealed]);

  // Set while the canvas is moving between the pane and the window. The old one reports an empty selection as
  // it goes and the new one before it has drawn, and neither is the author letting go of anything.
  const inTransitRef = useRef(false);
  const wake = useCallback(() => { inTransitRef.current = false; }, []);
  const onSelectionChange = useRef(props.onSelectionChange);
  onSelectionChange.current = props.onSelectionChange;
  const reportSelection = useCallback((ids: string[]) => {
    if (inTransitRef.current && !ids.length) return;
    inTransitRef.current = false;
    selectedIdsRef.current = ids;
    onSelectionChange.current?.(ids);
  }, []);
  // Every way in and out of the window goes through the same pair, so Escape and the dialog's own close carry
  // the selection exactly as the toggle does.
  const toggleFullscreen = useCallback(() => {
    inTransitRef.current = true;
    morph.toggle();
  }, [morph]);
  const { fullscreenRequested, onFullscreenRequestTaken } = entityPick;
  useEffect(() => {
    if (!fullscreenRequested) return;
    inTransitRef.current = true;
    morph.open();
    onFullscreenRequestTaken?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `morph` changes identity as it opens; only the request opens it
  }, [fullscreenRequested, onFullscreenRequestTaken]);
  const windowMorph = useMemo(
    () => ({ ...morph, close: () => { inTransitRef.current = true; morph.close(); } }),
    [morph],
  );

  const session: CanvasSession = {
    selectedIdsRef, lastSyncedRef, reportSelection, wake, selectedConnectionId, setSelectedConnectionId,
  };

  // DEV dev-router: `#dev?…&subtab=canvas&fullscreen=1` lands on the big canvas in one call. Tree-shaken in prod.
  const devFullscreen = useDevRoute()?.fullscreen;
  useEffect(() => {
    if (import.meta.env.DEV && devFullscreen) morph.open();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the route opens it; a `morph` rerun would re-open a closed window
  }, [devFullscreen]);

  const canvas = (
    <ReactFlowProvider>
      <CanvasInner
        {...props}
        entityPick={entityPick}
        session={session}
        fullscreen={morph.contentInOverlay}
        onToggleFullscreen={toggleFullscreen}
      />
    </ReactFlowProvider>
  );

  return (
    // The pane's own box stays laid out at its real size while the window is up: it is what the window grows
    // out of and shrinks back into, and a collapsed source has nothing to travel between.
    <div ref={hostRef} className="relative h-full w-full">
      {!morph.contentInOverlay && canvas}
      {morph.mounted && (
        <FullscreenShell
          morph={windowMorph}
          title={t(($) => $.editor.locationCanvas.locationsCanvas)}
          worldWindow
          // The control that opened the window went with the canvas, so closing has to be told where to land.
          returnFocus={() => hostRef.current?.querySelector<HTMLElement>('.react-flow__controls button:last-child')}
        >
          {/* Handed back to the pane the moment closing starts: the window is a fading panel by then, and
              the docked canvas has to be under it from the first frame. */}
          <div className="min-h-0 flex-1">{morph.contentInOverlay ? canvas : null}</div>
        </FullscreenShell>
      )}
    </div>
  );
};

const canvasReads = slicesToRead('locations', 'connections', 'entities', 'worldOverview');

const LocationCanvas = (props: CanvasReveal & {
  selectedId: string | null; onSelect: (id: string) => void; entityPick?: EntityPick;
}) => {
  // Never null here: `useDerivedWorld` below throws outside a world.
  const world = useAuthoredWorldPick(canvasReads)!;
  const placeholders = useDerivedWorld('allPlaceholders');
  const placementLetters = useDerivedWorld('placementLetters');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const { setLocations, setConnections, updateEntity, updateWorldOverview, addMedia } = useWorldActions();
  const data = useMemo(
    () => ({ ...world, placeholders, placementLetters, placeholderOwners, setLocations, setConnections, updateEntity, updateWorldOverview, addMedia }),
    [world, placeholders, placementLetters, placeholderOwners, setLocations, setConnections, updateEntity, updateWorldOverview, addMedia],
  );
  const snap = useCanvasSnap();
  const grid = useCanvasGridVisible();
  const connectionStyle = useCanvasConnectionStyle();
  return <LocationCanvasWorkspace {...props} data={data} preferences={{ snap, grid, connectionStyle }} />;
};

export default LocationCanvas;
// scroll-guard: allow canvas: canvas panels and popups own their wheel input
