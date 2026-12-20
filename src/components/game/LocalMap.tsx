import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ReactFlow, ReactFlowProvider, useReactFlow, useStore, type Edge, type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import { FloatingEdge } from '@/components/FloatingEdge';
import { MapBackgroundLayer } from '@/components/MapBackgroundLayer';
import { LockMark } from '@/components/game/LockLineText';
import { ArrowEnds, EntityCount, type MapNode, type MapNodeData } from '@/components/game/mapNodeParts';
import { CAMERA_MS } from '@/components/game/useLocalMapAnchor';
import { Tip } from '@/components/ui/tooltip';
import { toFlowEdge } from '@/lib/canvasEdges';
import { useCanvasConnectionStyle } from '@/lib/canvasPrefs';
import { LocationIcon } from '@/lib/elementIcons';
import { buildLocationCanvas, GROUP_HEADER, unnamedLocation } from '@/lib/locationCanvas';
import { frameLocalMap, LOCAL_MAP_HEIGHT, localMapMinZoom } from '@/lib/localMapFrame';
import { lockLinePlain, type LockLine } from '@/lib/inPlayWorld';
import type { MapRoster } from '@/lib/mapRoster';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import { useIsMobile } from '@/lib/useIsMobile';
import type { MapBackdrop } from '@/lib/useLocationBackdrop';
import { cn } from '@/lib/utils';
import type { Connection, GameLocation } from '@/types';

/**
 * The Local Map: the player's place and the places its Connections lead to, in the author's layout, small
 * enough for the Location tab. It never pans or zooms, so the wheel and a touch drag scroll the panel. Its
 * boxes are buttons that travel when `onSelect` is given, and named pictures when it is not; either way the
 * player's place is marked as current.
 *
 * `anchorId` is the place the camera frames and `currentLocationId` is the place the player stands in. They
 * are the same place until the camera is held apart from the player.
 */

/** Names hold about this many px on screen until a box runs out of room. */
const NAME_PX = 11;
/** A name's font size in canvas px: never below `NAME_MIN`, and capped by the room a box has. */
const NAME_MIN = 14;
const NAME_MAX_LEAF = 21;
const NAME_MAX_GROUP = 24;
/** The widest the camera may be set; the framing's own limits sit inside it. */
const CAMERA_MIN_ZOOM = 0.05;
const CAMERA_MAX_ZOOM = 1;
/** The here marker: thicker than the full Map's, so it holds at the Local Map's small zoom. */
const hereRingThick = 'border-primary ring-4 ring-primary';

/** Where a click on a box goes; absent, the boxes are pictures. Context, so marking one box redraws no other. */
const SelectContext = createContext<((id: string) => void) | undefined>(undefined);

const Face = ({ id, data, group }: { id: string; data: MapNodeData; group?: boolean }) => {
  const zoom = useStore((s) => s.transform[2]);
  const select = useContext(SelectContext);
  const font = Math.min(Math.max(NAME_MIN, NAME_PX / zoom), group ? NAME_MAX_GROUP : NAME_MAX_LEAF);
  const name = data.lockedLine ? `${data.label}, ${data.lockedLine}` : data.label;
  const className = cn(
    'flex w-full items-center gap-1 bg-card px-2',
    group ? 'rounded-t-md border-b' : cn('h-full justify-center rounded-md border text-center', data.here && hereRingThick),
    data.lockedLine ? 'text-muted-foreground' : 'text-card-foreground',
    select && (data.lockedLine ? 'cursor-not-allowed' : 'hover:bg-accent hover:text-accent-foreground'),
  );
  const style = { fontSize: font, lineHeight: 1.1, ...(group ? { height: GROUP_HEADER } : {}) };
  const face = (
    <>
      {data.here && <LocationIcon className="shrink-0 text-primary" style={{ width: font, height: font }} aria-hidden="true" />}
      {data.lockedLine && <LockMark />}
      <span aria-hidden="true" className={group ? 'truncate' : 'line-clamp-2'}>{data.label}</span>
    </>
  );
  return (
    <Tip tip={data.lockedLine ? `${data.label}\n${data.lockedLine}` : data.label} labelsChild={false}>
      {select ? (
        <button
          type="button"
          aria-label={name}
          aria-current={data.here ? 'location' : undefined}
          aria-disabled={data.lockedLine ? true : undefined}
          onClick={() => select(id)}
          style={style}
          className={className}
        >
          {face}
        </button>
      ) : (
        <div role="img" aria-label={name} aria-current={data.here ? 'location' : undefined} style={style} className={className}>
          {face}
        </div>
      )}
    </Tip>
  );
};

const LocalLocationNode = ({ id, data }: NodeProps<MapNode>) => (
  <>
    <Face id={id} data={data} />
    <EntityCount place={data.entities} />
    <ArrowEnds />
  </>
);

const LocalGroupNode = ({ id, data }: NodeProps<MapNode>) => (
  <div className={cn('h-full w-full rounded-md border bg-muted/40', data.here && hereRingThick)}>
    <Face id={id} data={data} group />
    <EntityCount place={data.entities} />
    <ArrowEnds />
  </div>
);

const nodeTypes = { location: LocalLocationNode, locationGroup: LocalGroupNode };
const edgeTypes = { floating: FloatingEdge };

export interface LocalMapProps {
  locations: GameLocation[];
  connections: Connection[];
  /** The place the player stands in: marked as here. */
  currentLocationId: string | null;
  /** The place the camera frames. */
  anchorId: string | null;
  entitiesAt?: MapRoster;
  /** The Map Background's visible image, drawn where the author placed it. */
  background?: MapBackdrop;
  /** A past turn: drawn dimmed. */
  dimmed?: boolean;
  /** Why the player may not travel to a box; null when they may. */
  lockLineOf?: (locationId: string) => LockLine | null;
  resolveText?: (text: string) => string;
  /** A click on a box. Given, the boxes are buttons; it decides whether the click travels. */
  onSelect?: (locationId: string) => void;
}

function Inner({
  locations, connections, currentLocationId, anchorId, entitiesAt, background, dimmed, lockLineOf, resolveText, onSelect,
}: LocalMapProps) {
  const { i18n } = useTranslation('play');
  const mobile = useIsMobile();
  const reducedMotion = usePrefersReducedMotion();
  const [connectionStyle] = useCanvasConnectionStyle();
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const framedAnchor = useRef<string | null>(null);
  const { setViewport } = useReactFlow();

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const read = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // A move to a different place glides; the first frame, a resize and a world change land at once.
  useEffect(() => {
    if (!ready || !anchorId) return;
    const viewport = frameLocalMap({ placeId: anchorId, locations, connections, view: size, minZoom: localMapMinZoom(mobile) });
    if (!viewport) return;
    const glide = framedAnchor.current !== null && framedAnchor.current !== anchorId && !reducedMotion;
    framedAnchor.current = anchorId;
    void setViewport(viewport, { duration: glide ? CAMERA_MS : 0 });
  }, [ready, anchorId, locations, connections, size, mobile, reducedMotion, setViewport]);

  const lockedText = useCallback((id: string): string | undefined => {
    const line = lockLineOf?.(id);
    return line ? lockLinePlain(line, resolveText ?? ((text) => text)) : undefined;
  }, [lockLineOf, resolveText]);

  const map = useMemo(
    () => buildLocationCanvas(locations, connections, { resolveName: (location) => location.name || unnamedLocation() }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- i18n.language is the trigger for the unnamed name, not an input
    [locations, connections, i18n.language],
  );

  const nodes = useMemo<MapNode[]>(() => map.nodes.map((node) => ({
    id: node.id,
    type: node.type,
    position: node.position,
    ...(node.parentId ? { parentId: node.parentId } : {}),
    width: node.width,
    height: node.height,
    // xyflow drops pointer events on nodes that cannot be dragged or selected.
    ...(onSelect ? { style: { pointerEvents: 'auto' as const } } : {}),
    data: {
      label: node.data.label,
      here: node.id === currentLocationId,
      entities: entitiesAt?.[node.id],
      lockedLine: lockedText(node.id),
    },
  })), [map, currentLocationId, entitiesAt, lockedText, onSelect]);

  // Lines only: travel hints spoil the route, and a screen reader skips the drawing for the names.
  const edges = useMemo<Edge[]>(
    () => map.edges.map((edge) => ({
      ...toFlowEdge({ ...edge, label: undefined }, connectionStyle, { interactive: false }),
      domAttributes: { 'aria-hidden': true },
    })),
    [map, connectionStyle],
  );

  return (
    <div
      ref={wrap}
      data-local-map
      // The pane would swallow a touch drag; panning up and down is the panel's scroll.
      className={cn('relative w-full shrink-0 overflow-hidden rounded-md border bg-background [&_.react-flow\\_\\_pane]:touch-pan-y', dimmed && 'opacity-60')}
      style={{ height: mobile ? LOCAL_MAP_HEIGHT.mobile : LOCAL_MAP_HEIGHT.desktop }}
    >
      <SelectContext.Provider value={onSelect}>
      <ReactFlow<MapNode, Edge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        panOnDrag={false}
        panOnScroll={false}
        zoomOnScroll={false}
        zoomOnPinch={false}
        zoomOnDoubleClick={false}
        preventScrolling={false}
        onInit={() => setReady(true)}
        minZoom={CAMERA_MIN_ZOOM}
        maxZoom={CAMERA_MAX_ZOOM}
        proOptions={{ hideAttribution: true }}
        className="h-full w-full"
      >
        {background && <MapBackgroundLayer src={background.data} frame={background.frame} opacity={background.opacity} />}
      </ReactFlow>
      </SelectContext.Provider>
    </div>
  );
}

/** The Local Map, or nothing for a world of one location. */
export function LocalMap(props: LocalMapProps) {
  if (props.locations.length < 2 || !props.anchorId) return null;
  return <ReactFlowProvider><Inner {...props} /></ReactFlowProvider>;
}
