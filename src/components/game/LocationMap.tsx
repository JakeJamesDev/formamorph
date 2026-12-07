import { formatList } from '@/i18n/formatLocale';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import {
  Background, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import { EntitiesIcon, LocationIcon } from '@/lib/elementIcons';
import { FloatingEdge } from '@/components/FloatingEdge';
import { toFlowEdge } from '@/lib/canvasEdges';
import { useCanvasConnectionStyle } from '@/lib/canvasPrefs';
import {
  buildLocationCanvas, CANVAS_GRID, implicitCanvasEdges, isTravelClick, mapFocus, TOUCH_SLOP, unnamedLocation,
  type TravelPress,
} from '@/lib/locationCanvas';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { CanvasControls } from '@/components/CanvasControls';
import { Tip } from '@/components/ui/tooltip';
import { MapBackgroundLayer } from '@/components/MapBackgroundLayer';
import type { MapBackdrop } from '@/lib/useLocationBackdrop';
import { cn } from '@/lib/utils';
import { LockMark } from '@/components/game/LockLineText';
import { lockLinePlain, type LockLine } from '@/lib/inPlayWorld';
import type { MapPlace, MapRoster } from '@/lib/mapRoster';
import type { Connection, GameLocation } from '@/types';

/**
 * The Map: the world as its author arranged it on the Locations Canvas, handed to the player to travel by.
 * One mapping draws both — the same boxes, the same nesting, the same arrows — so arranging the canvas is
 * also authoring what a player sees.
 *
 * What is dropped on the way across is the authoring: nothing here can be moved, connected or selected, and
 * the canvas's diagnostics — the start marker, the unreachable warning — stay with the author they were
 * written for. What is added is the player: the box they are standing in is marked, and clicking a box travels
 * there, from anywhere, arrows or no arrows (ADR-0006). A locked box shows a lock and its line in the tip, and
 * refuses the click (ADR-0018).
 */

interface MapNodeData extends Record<string, unknown> {
  label: string;
  /** The box the player is standing in. */
  here: boolean;
  /** The names and unknown entries standing in this box. */
  entities?: MapPlace;
  /** Why the player may not travel here, as plain text. Absent when they may. */
  lockedLine?: string;
}

type MapNode = Node<MapNodeData>;

/** Where a click on a box goes. Carried as context so marking one box is not a redraw of every box. */
const TravelContext = createContext<(id: string, event: React.MouseEvent) => void>(() => {});

/** Marked as the player's own: the box they are standing in. */
const hereRing = 'border-primary ring-2 ring-primary';

/** The clickable face both node shapes share: the location's name, pinned where the player is standing,
 *  wired to travel. Each shape supplies only the geometry the button fills. */
const TravelButton = ({ id, data, className }: {
  id: string;
  data: MapNodeData;
  className: string;
}) => {
  const travel = useContext(TravelContext);
  return (
    // A small box clips a long name, so the tip spells it out; the button still names itself by it.
    <Tip tip={data.lockedLine ? `${data.label}
${data.lockedLine}` : data.label} labelsChild={false}>
      <button
        type="button"
        aria-current={data.here ? 'location' : undefined}
        aria-disabled={data.lockedLine ? true : undefined}
        aria-description={data.lockedLine}
        onClick={(event) => travel(id, event)}
        className={cn(
          'items-center gap-1.5 bg-card text-label',
          data.lockedLine ? 'cursor-not-allowed text-muted-foreground' : 'text-card-foreground hover:bg-accent hover:text-accent-foreground',
          className,
        )}
      >
        {data.here && <LocationIcon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />}
        {data.lockedLine && <LockMark />}
        <span className="truncate">{data.label}</span>
      </button>
    </Tip>
  );
};

/** The tip for a box's badge: the names on one line, the unknown count on the next. */
const entityTip = (t: TFunction<'play'>, { named, unknown }: MapPlace): string =>
  [formatList(named, 'unit'), unknown ? t(($) => $.play.locationMap.unknown, { count: unknown }) : ''].filter(Boolean).join('\n');

/** The entities in a box, on its top-right corner: the named count, then the unknown count marked "?". A part
 *  of zero is left out. The tip lists the names, then the unknowns. */
const EntityCount = ({ place }: { place?: MapPlace }) => {
  const { t } = useTranslation('play');
  if (!place || (!place.named.length && !place.unknown)) return null;
  return (
    <Tip tip={entityTip(t, place)}>
      <span role="img" className="absolute -right-2 -top-2 z-10 flex items-center gap-0.5 rounded-full border bg-card px-1.5 text-meta text-muted-foreground shadow-sm">
        <EntitiesIcon className="h-3 w-3" aria-hidden="true" />
        {place.named.length > 0 && <span data-part="named">{place.named.length}</span>}
        {place.unknown > 0 && <span data-part="unknown">{place.named.length > 0 ? `+${place.unknown}?` : `${place.unknown}?`}</span>}
      </span>
    </Tip>
  );
};

/** Unseen ends xyflow needs before it draws an arrow; `FloatingEdge` ignores where they sit. */
const ArrowEnds = () => (
  <>
    <Handle type="source" position={Position.Top} isConnectable={false} className="!pointer-events-none !opacity-0" />
    <Handle type="target" position={Position.Top} isConnectable={false} className="!pointer-events-none !opacity-0" />
  </>
);

/** A location with no sub-locations: one box carrying its name, the whole of it the way there. */
const MapLocationNode = ({ id, data }: NodeProps<MapNode>) => (
  <>
    <TravelButton
      id={id}
      data={data}
      className={cn('flex h-full w-full justify-center rounded-md border px-3', data.here && hereRing)}
    />
    <EntityCount place={data.entities} />
    <ArrowEnds />
  </>
);

/** A location holding sub-locations: a box around them, named along its top. The name is the way *to* it —
 *  the frame itself is the places inside, so only the strip along the top travels. */
const MapGroupNode = ({ id, data }: NodeProps<MapNode>) => (
  <div className={cn('h-full w-full rounded-md border bg-muted/40', data.here && hereRing)}>
    <TravelButton id={id} data={data} className="flex w-full rounded-t-md border-b px-3 py-1.5" />
    <EntityCount place={data.entities} />
    <ArrowEnds />
  </div>
);

const nodeTypes = { location: MapLocationNode, locationGroup: MapGroupNode };
const edgeTypes = { floating: FloatingEdge };

const LocationMap = ({ locations, connections, currentLocationId, entitiesAt, background, onTravel, lockLineOf, resolveText }: {
  locations: GameLocation[];
  connections: Connection[];
  currentLocationId: string | null;
  entitiesAt?: MapRoster;
  /** The Map Background's visible image, drawn where the author placed it. */
  background?: MapBackdrop;
  onTravel: (location: GameLocation) => void;
  /** Why the player may not travel to a box; null when they may. */
  lockLineOf?: (locationId: string) => LockLine | null;
  resolveText?: (text: string) => string;
}) => {
  const { i18n } = useTranslation('play');
  // The same shape the canvas draws arrows in — presentation, and one person's own preference, so someone who
  // both authors and plays reads one map rather than two.
  const [connectionStyle] = useCanvasConnectionStyle();
  // Where the press that is about to become a click went down; `isTravelClick` judges the click against it.
  const pressRef = useRef<TravelPress | null>(null);

  const travel = useCallback((id: string, event: React.MouseEvent) => {
    if (!isTravelClick(pressRef.current, { x: event.clientX, y: event.clientY, detail: event.detail })) return;
    const location = locations.find((l) => l.id === id);
    if (location) onTravel(location);
  }, [locations, onTravel]);

  const lockedText = useCallback((id: string) => {
    const line = lockLineOf?.(id);
    return line ? lockLinePlain(line, resolveText ?? ((text) => text)) : undefined;
  }, [lockLineOf, resolveText]);

  // The layout does not depend on who is focused, so a hover redraws arrows and never the boxes.
  const map = useMemo(
    () => buildLocationCanvas(locations, connections, {
      resolveName: (location) => location.name || unnamedLocation(),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- i18n.language is the trigger for the unnamed name, not an input
    [locations, connections, i18n.language],
  );

  // Implicit arrows come from where the player stands, plus the box under the pointer. A touch screen has
  // no hover: its stray mouse events must not leave arrows behind.
  // eslint-disable-next-line i18next/no-literal-string -- a media query
  const canHover = useMediaQuery('(hover: hover)');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const hovered = canHover ? hoveredId : null;
  const implicitEdges = useMemo(
    () => implicitCanvasEdges(locations, connections, mapFocus({ current: currentLocationId, hovered })),
    [locations, connections, currentLocationId, hovered],
  );

  const nodes = useMemo<MapNode[]>(() => map.nodes.map((node) => ({
    id: node.id,
    type: node.type,
    position: node.position,
    ...(node.parentId ? { parentId: node.parentId } : {}),
    width: node.width,
    height: node.height,
    // A box nothing can be done *to* is a box xyflow stops sending clicks to — and being clicked is the
    // whole of what a box on the Map is for, so it takes its pointer events back.
    style: { pointerEvents: 'auto' as const },
    data: { label: node.data.label, here: node.id === currentLocationId, entities: entitiesAt?.[node.id], lockedLine: lockedText(node.id) },
  })), [map, currentLocationId, entitiesAt, lockedText]);

  const edges = useMemo<Edge[]>(
    // Travel hints often spoil the route, so the player sees only the lines.
    () => [...map.edges, ...implicitEdges].map((edge) => toFlowEdge({ ...edge, label: undefined }, connectionStyle, { interactive: false })),
    [map, implicitEdges, connectionStyle],
  );

  return (
    <div
      className="h-full w-full"
      onPointerDownCapture={(event) => {
        pressRef.current = {
          at: { x: event.clientX, y: event.clientY },
          ...(event.pointerType === 'touch' ? { slop: TOUCH_SLOP } : {}),
        };
      }}
      // The browser's menu never opens over the map, exactly as on the canvas: every button that isn't
      // clicking a box is a pan, and the platform answers the right one's release with a menu.
      onContextMenu={(event) => event.preventDefault()}
      // d3-zoom starts a pan without cancelling the press's own default, and a middle press's default is
      // Chrome's autoscroll — a second scroll mode fighting the pan it rides on. The left button keeps its
      // default: pressing a location box has focus to hand out.
      onMouseDownCapture={(event) => { if (event.button !== 0) event.preventDefault(); }}
    >
      <TravelContext.Provider value={travel}>
        <ReactFlow<MapNode, Edge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          // Readonly: the layout is the author's, and play never writes the authored world.
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          // A large world keeps only the boxes and arrows in view in the DOM.
          onlyRenderVisibleElements
          onNodeMouseEnter={(_, node) => setHoveredId(node.id)}
          onNodeMouseLeave={() => setHoveredId(null)}
          // A pan can cull the hovered box, and a culled box never sends its mouse-leave.
          onMoveStart={() => setHoveredId(null)}
          elementsSelectable={false}
          edgesFocusable={false}
          // Any button's drag pans — the canvas's right- and middle-drag panning, plus the left button,
          // which a readonly map has no marquee to reserve for. Two fingers pinch.
          panOnDrag={[0, 1, 2]}
          zoomOnPinch
          minZoom={0.2}
          fitView
          attributionPosition="bottom-left"
          className="h-full w-full"
        >
          {/* The grid is an authoring aid — what a location snaps to. The player gets the plain ground. */}
        {/* eslint-disable-next-line i18next/no-literal-string -- a CSS color */}
        <Background className="!bg-background" color="transparent" gap={CANVAS_GRID} />
          {background && <MapBackgroundLayer src={background.data} frame={background.frame} opacity={background.opacity} />}
          <CanvasControls />
        </ReactFlow>
      </TravelContext.Provider>
    </div>
  );
};

export default LocationMap;
