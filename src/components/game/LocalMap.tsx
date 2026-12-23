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
import { buildLocationCanvas, CLICK_SLOP, GROUP_HEADER, isTravelClick, TOUCH_SLOP, unnamedLocation, type TravelPress } from '@/lib/locationCanvas';
import {
  frameLocalMap, LOCAL_MAP_HEIGHT, localMapMinZoom, localMapPanLimits, panLocalMap, type LocalMapViewport,
} from '@/lib/localMapFrame';
import { lockLinePlain, type LockLine } from '@/lib/inPlayWorld';
import type { MapRoster } from '@/lib/mapRoster';
import { usePrefersReducedMotion } from '@/lib/usePrefersReducedMotion';
import { useIsMobile } from '@/lib/useIsMobile';
import type { MapBackdrop } from '@/lib/useLocationBackdrop';
import { cn } from '@/lib/utils';
import type { Connection, GameLocation } from '@/types';

/**
 * The Local Map: the player's place and the places its Connections lead to, in the author's layout, small
 * enough for the Location tab. A mouse drag or a two-finger drag pans it, within limits; it never zooms, so the
 * wheel and a one-finger drag scroll the panel. Its boxes are buttons that travel when `onSelect` is given, and
 * named pictures when it is not; either way the player's place is marked as current.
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
const SelectContext = createContext<((id: string, event: React.MouseEvent) => void) | undefined>(undefined);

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
          onClick={(event) => select(id, event)}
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
  /** Changes whenever the camera is asked to reframe, also at the same place: a pan clears on it. */
  reframeKey?: number;
  /** Told whether the camera sits away from its framed view. */
  onPannedChange?: (panned: boolean) => void;
  /** Told when the camera starts a glide back. */
  onGlide?: () => void;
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

/** A pan this close to the framed view counts as not panned, in px. */
const AT_FRAME = 0.5;

interface Point { x: number; y: number }

function Inner({
  locations, connections, currentLocationId, anchorId, reframeKey = 0, entitiesAt, background, dimmed, lockLineOf, resolveText, onSelect,
  onPannedChange, onGlide,
}: LocalMapProps) {
  const { i18n } = useTranslation('play');
  const mobile = useIsMobile();
  const reducedMotion = usePrefersReducedMotion();
  const [connectionStyle] = useCanvasConnectionStyle();
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const [dragging, setDragging] = useState(false);
  /** The last framed camera: the place, the reframe count and the viewport it set. */
  const framed = useRef<{ anchor: string; key: number; viewport: LocalMapViewport } | null>(null);
  const panned = useRef(false);
  const { setViewport, getViewport } = useReactFlow();
  // The parent's callbacks, read at call time so a new identity never reframes the camera.
  const callbacks = useRef({ onPannedChange, onGlide });
  callbacks.current = { onPannedChange, onGlide };

  const markPanned = useCallback((next: boolean) => {
    if (panned.current === next) return;
    panned.current = next;
    callbacks.current.onPannedChange?.(next);
  }, []);
  useEffect(() => () => callbacks.current.onPannedChange?.(false), []);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const read = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // A new place or reframe request glides and clears a pan; other changes land at once; a drag defers it.
  useEffect(() => {
    if (!ready || !anchorId || dragging) return;
    const viewport = frameLocalMap({ placeId: anchorId, locations, connections, view: size, minZoom: localMapMinZoom(mobile) });
    if (!viewport) return;
    const last = framed.current;
    const requested = !last || last.anchor !== anchorId || last.key !== reframeKey;
    if (!requested && panned.current) {
      // The pan stays, and is measured from the view the new size frames.
      framed.current = { ...last, viewport };
      return;
    }
    // Only a camera that has somewhere to go glides: a reframe at the framed view moves nothing, so it blocks no click.
    const glide = last !== null && requested && !reducedMotion && (last.anchor !== anchorId || panned.current);
    framed.current = { anchor: anchorId, key: reframeKey, viewport };
    markPanned(false);
    if (glide) callbacks.current.onGlide?.();
    void setViewport(viewport, { duration: glide ? CAMERA_MS : 0 });
  }, [ready, anchorId, reframeKey, dragging, locations, connections, size, mobile, reducedMotion, setViewport, markPanned]);

  // A mouse drag or two fingers pan; one finger scrolls the panel. The library's pan takes one finger only.
  const mouse = useRef<{ id: number; down: Point; active: boolean; button: number } | null>(null);
  const touches = useRef(new Map<number, Point>());
  const grip = useRef<{ from: LocalMapViewport; at: Point } | null>(null);
  // Set once the press became a pan, wherever it ends; the click that follows never travels.
  const panPressed = useRef(false);

  const centroid = (): Point => {
    const all = [...touches.current.values()];
    return { x: all.reduce((sum, p) => sum + p.x, 0) / all.length, y: all.reduce((sum, p) => sum + p.y, 0) / all.length };
  };
  const grab = (at: Point) => { grip.current = { from: getViewport(), at }; panPressed.current = true; setDragging(true); };
  const release = () => { grip.current = null; setDragging(false); };
  const drag = (at: Point) => {
    const hold = grip.current;
    const home = framed.current?.viewport;
    if (!hold || !home) return;
    const limits = localMapPanLimits({ locations, view: size, zoom: hold.from.zoom });
    if (!limits) return;
    // The framed view is always reachable, whatever the limits say.
    const reach = {
      minX: Math.min(limits.minX, home.x), maxX: Math.max(limits.maxX, home.x),
      minY: Math.min(limits.minY, home.y), maxY: Math.max(limits.maxY, home.y),
    };
    const next = panLocalMap(hold.from, at.x - hold.at.x, at.y - hold.at.y, reach);
    void setViewport(next, { duration: 0 });
    markPanned(Math.abs(next.x - home.x) > AT_FRAME || Math.abs(next.y - home.y) > AT_FRAME);
  };

  const press = useRef<TravelPress | null>(null);
  // A mouse press is followed on the window, so a drag that leaves the map keeps panning.
  const live = useRef({ move: (_: PointerEvent) => {}, end: (_: PointerEvent) => {} });
  const windowMove = useCallback((event: PointerEvent) => live.current.move(event), []);
  const windowEnd = useCallback((event: PointerEvent) => live.current.end(event), []);
  const stopFollowing = useCallback(() => {
    window.removeEventListener('pointermove', windowMove);
    window.removeEventListener('pointerup', windowEnd);
    window.removeEventListener('pointercancel', windowEnd);
  }, [windowMove, windowEnd]);
  useEffect(() => stopFollowing, [stopFollowing]);
  live.current.move = (event) => {
    const held = mouse.current;
    if (!held || held.id !== event.pointerId) return;
    // A release outside the page leaves no pointerup: a move with no button down ends the drag.
    if (event.buttons === 0) { live.current.end(event); return; }
    // A second button joins as a move, not a press: the click that follows is not a plain left click.
    if ((event.buttons & (event.buttons - 1)) !== 0) panPressed.current = true;
    const at = { x: event.clientX, y: event.clientY };
    if (!held.active) {
      if (Math.hypot(at.x - held.down.x, at.y - held.down.y) <= CLICK_SLOP) return;
      held.active = true;
      grab(held.down);
    }
    drag(at);
  };
  // Windows opens the menu on the release of a right drag, wherever it lands: the next menu is blocked, once.
  const menuGuard = useRef<(() => void) | null>(null);
  const clearMenuGuard = useCallback(() => { menuGuard.current?.(); menuGuard.current = null; }, []);
  const guardNextMenu = useCallback(() => {
    clearMenuGuard();
    const block = (event: Event) => { event.preventDefault(); clearMenuGuard(); };
    window.addEventListener('contextmenu', block, true);
    window.addEventListener('pointerdown', clearMenuGuard, true);
    menuGuard.current = () => {
      window.removeEventListener('contextmenu', block, true);
      window.removeEventListener('pointerdown', clearMenuGuard, true);
    };
  }, [clearMenuGuard]);
  useEffect(() => clearMenuGuard, [clearMenuGuard]);
  live.current.end = (event) => {
    const held = mouse.current;
    if (!held || held.id !== event.pointerId) return;
    mouse.current = null;
    stopFollowing();
    if (held.active) {
      release();
      if (held.button === 2) guardNextMenu();
    }
  };

  const onPointerDownCapture = (event: React.PointerEvent) => {
    panPressed.current = false;
    press.current = { at: { x: event.clientX, y: event.clientY }, ...(event.pointerType === 'touch' ? { slop: TOUCH_SLOP } : {}) };
    const at = { x: event.clientX, y: event.clientY };
    if (event.pointerType === 'touch') {
      touches.current.set(event.pointerId, at);
      if (touches.current.size >= 2) grab(centroid());
    } else if (event.button > 2 || (event.pointerType === 'pen' && event.button !== 0)) {
      // Back, forward, and a pen's barrel or eraser press pan nothing.
    } else {
      // A press whose release was lost (the window lost focus) must not leave its drag holding the camera.
      if (mouse.current?.active) release();
      stopFollowing();
      mouse.current = { id: event.pointerId, down: at, active: false, button: event.button };
      window.addEventListener('pointermove', windowMove);
      window.addEventListener('pointerup', windowEnd);
      window.addEventListener('pointercancel', windowEnd);
    }
  };
  // A finger's moves stay with the element it touched, so the map hears them.
  const onTouchMove = (event: React.PointerEvent) => {
    if (event.pointerType !== 'touch' || !touches.current.has(event.pointerId)) return;
    touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (grip.current) drag(centroid());
  };
  const onTouchEnd = (event: React.PointerEvent) => {
    if (event.pointerType !== 'touch' || !touches.current.delete(event.pointerId)) return;
    if (touches.current.size < 2) release();
    else grab(centroid());
  };

  // A browser takes a two-finger touch for a page zoom or a scroll unless the page says it will not.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const keep = (event: TouchEvent) => { if (event.touches.length > 1 && event.cancelable) event.preventDefault(); };
    el.addEventListener('touchstart', keep, { passive: false });
    el.addEventListener('touchmove', keep, { passive: false });
    return () => { el.removeEventListener('touchstart', keep); el.removeEventListener('touchmove', keep); };
  }, []);

  /** A click that follows a drag never travels; one with no drag in it does, and so does a keyboard press. */
  const choose = useCallback((id: string, event: React.MouseEvent) => {
    if (event.button !== 0 || (event.detail > 0 && panPressed.current)) return;
    if (!isTravelClick(press.current, { x: event.clientX, y: event.clientY, detail: event.detail })) return;
    onSelect?.(id);
  }, [onSelect]);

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
      data-panning={dragging ? '' : undefined}
      className={cn('relative w-full shrink-0 select-none overflow-hidden rounded-md border bg-background', dimmed && 'opacity-60')}
      style={{ height: mobile ? LOCAL_MAP_HEIGHT.mobile : LOCAL_MAP_HEIGHT.desktop }}
      // The Map Background is an image, and a press on it would start the browser's own drag of it.
      onDragStart={(event) => event.preventDefault()}
      // As on the full Map: no menu over the map, and no autoscroll or paste from a press that is not the left button.
      onContextMenu={(event) => event.preventDefault()}
      onMouseDownCapture={(event) => { if (event.button !== 0) event.preventDefault(); }}
      onPointerDownCapture={onPointerDownCapture}
      onPointerMove={onTouchMove}
      onPointerUp={onTouchEnd}
      onPointerCancel={onTouchEnd}
    >
      <SelectContext.Provider value={onSelect ? choose : undefined}>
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
