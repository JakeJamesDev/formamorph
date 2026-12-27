/**
 * The Formaquestion Mascot as data: the rig, its codec, the composition that decides what draws, and the
 * pick warnings. No other module reads a layer's kind; the renderer draws the composition's list as given.
 */
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { isRecord } from '@/lib/tools/toolValidation';
import { DEFAULT_MASCOT_TRANSITION, parseMascotTransition, type MascotTransition } from './mascotTransition';

/** The default rig's images, bundled under `mascotAssets/`. Cut from the author's layered file by `scripts/cutMascotRig.mjs`. */
export const MASCOT_ASSET_NAMES = [
  // eslint-disable-next-line no-restricted-syntax -- layer, pick and image ids
  'base', 'blush', 'right-closed', 'left-closed',
  'eyebrows-raised', 'eyebrows-furrowed',
  'eyes-heart', 'eyes-lidded', 'eyes-crying', 'eyes-tiny', 'eyes-wide', 'eyes-shocked', 'eyes-closed',
  'eyes-looking-up', 'eyes-dizzy', 'eyes-blank',
  'arms-thinking', 'arms-no-thinking', 'arms-wave', 'arms-no-wave',
  'mouth-wiggly', 'mouth-cat', 'mouth-grin', 'mouth-open', 'mouth-small-o', 'mouth-frown',
] as const;

export type MascotAssetName = (typeof MASCOT_ASSET_NAMES)[number];

/**
 * An image of the rig: a bundled asset of the default rig, a player image by its id in the mascot image store,
 * or a layer of installed Supporter content by its listing, revision and place in the card's image table.
 */
export type MascotImageRef =
  | { readonly kind: 'bundled'; readonly name: MascotAssetName }
  | { readonly kind: 'stored'; readonly id: string }
  | { readonly kind: 'supporter'; readonly id: string; readonly revision: number; readonly index: number };

/** One key per distinct image, for lists and caches that follow images. */
export function mascotImageKey(ref: MascotImageRef): string {
  // eslint-disable-next-line i18next/no-literal-string -- layer, pick and image ids
  if (ref.kind === 'bundled') return `bundled:${ref.name}`;
  // eslint-disable-next-line i18next/no-literal-string -- layer, pick and image ids
  if (ref.kind === 'stored') return `stored:${ref.id}`;
  // eslint-disable-next-line i18next/no-literal-string -- layer, pick and image ids
  return `supporter:${ref.id}@${ref.revision}#${ref.index}`;
}

/** An expression is the AI's to pick, one at a time; a state stacks with others and belongs to the player and the app. */
// eslint-disable-next-line no-restricted-syntax -- layer, pick and image ids
export const MASCOT_LAYER_KINDS = ['expression', 'state'] as const;
export type MascotLayerKind = (typeof MASCOT_LAYER_KINDS)[number];

/** One row of the rig. Its images draw in order over the base, stretched to the base size. */
export interface MascotLayer {
  readonly id: string;
  readonly name: string;
  readonly kind: MascotLayerKind;
  /** A disabled layer never draws, and the AI cannot pick it. */
  readonly enabled: boolean;
  readonly images: readonly MascotImageRef[];
}

/** The look of one app moment: a layer id for its expression and one for its state, either of which may be empty. */
export interface MascotPick {
  readonly expression: string | null;
  readonly state: string | null;
}

// eslint-disable-next-line no-restricted-syntax -- layer, pick and image ids
export const MASCOT_PICK_NAMES = ['initial', 'idle', 'thinking'] as const;
export type MascotPickName = (typeof MASCOT_PICK_NAMES)[number];

/** The head-only view: a crop of the base, in base pixels. */
export interface MascotMask {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface MascotRig {
  readonly base: MascotImageRef;
  /** One ordered list for both kinds. List order is draw order. */
  readonly layers: readonly MascotLayer[];
  /** Null is the whole base. */
  readonly mask: MascotMask | null;
  readonly picks: { readonly [K in MascotPickName]: MascotPick };
  /** The Voice chip's text: how the help answers sound while the mascot is on. */
  readonly voice: string;
  /** How the mascot moves on a change of look. */
  readonly transition: MascotTransition;
}

/** The window's moment: the first look of an app load, a question in flight, or an answer on screen. */
export type MascotPhase = 'initial' | 'thinking' | 'answering';

const bundled = (name: MascotAssetName): MascotImageRef => ({ kind: 'bundled', name });

const defaultLayer = (id: DefaultLayerId, kind: MascotLayerKind, images: readonly MascotAssetName[]): MascotLayer =>
  ({ id, name: defaultLayerName(id), kind, enabled: true, images: images.map(bundled) });

const NO_PICK: MascotPick = { expression: null, state: null };

/** The default rig's layers. The ids stay stable for picks and saved rigs. */
type DefaultLayerId = 'wave' | 'rest' | 'thinking' | 'happy' | 'excited' | 'surprised' | 'pondering' | 'confused' | 'sad' | 'smitten' | 'dizzy' | 'wink' | 'flustered' | 'unimpressed';

/** A default layer's name. The AI and the player see it, in the UI Language of the moment the rig is made (Q8). */
function defaultLayerName(id: DefaultLayerId): string {
  switch (id) {
    case 'wave': return i18n.t(($) => $.game.formaquestion.layers.wave);
    case 'rest': return i18n.t(($) => $.game.formaquestion.layers.rest);
    case 'thinking': return i18n.t(($) => $.game.formaquestion.layers.thinking);
    case 'happy': return i18n.t(($) => $.game.formaquestion.layers.happy);
    case 'excited': return i18n.t(($) => $.game.formaquestion.layers.excited);
    case 'surprised': return i18n.t(($) => $.game.formaquestion.layers.surprised);
    case 'pondering': return i18n.t(($) => $.game.formaquestion.layers.pondering);
    case 'confused': return i18n.t(($) => $.game.formaquestion.layers.confused);
    case 'sad': return i18n.t(($) => $.game.formaquestion.layers.sad);
    case 'smitten': return i18n.t(($) => $.game.formaquestion.layers.smitten);
    case 'dizzy': return i18n.t(($) => $.game.formaquestion.layers.dizzy);
    case 'wink': return i18n.t(($) => $.game.formaquestion.layers.wink);
    case 'flustered': return i18n.t(($) => $.game.formaquestion.layers.flustered);
    case 'unimpressed': return i18n.t(($) => $.game.formaquestion.layers.unimpressed);
  }
}

/** The Voice of the default rig: prompt text, so it stays English (Q7). */
const DEFAULT_MASCOT_VOICE = fixedEnglish('Playful and cheerful, with a light touch of humor. Keep the fun in your word choice.');

let builtRig: { language: string; rig: MascotRig } | null = null;

/**
 * The rig a player starts with, and the fallback for a stored rig that cannot be read. It is built again when
 * the UI Language changes, so a copy into storage holds the layer names of the language at that moment.
 */
export function defaultMascotRig(): MascotRig {
  if (builtRig?.language !== i18n.language) builtRig = { language: i18n.language, rig: buildDefaultMascotRig() };
  return builtRig.rig;
}

function buildDefaultMascotRig(): MascotRig {
  return {
    base: bundled('base'),
    // Each face stacks its overlays in the order the layered file does: mouth, eyes, winks, blush, eyebrows.
    layers: [
      defaultLayer('wave', 'state', ['arms-wave', 'arms-no-thinking']),
      defaultLayer('rest', 'state', ['arms-no-wave', 'arms-no-thinking']),
      defaultLayer('thinking', 'state', ['arms-no-wave', 'arms-thinking']),
      defaultLayer('happy', 'expression', ['mouth-grin', 'eyes-closed']),
      defaultLayer('excited', 'expression', ['mouth-grin', 'eyes-closed', 'blush']),
      defaultLayer('surprised', 'expression', ['mouth-open', 'eyes-shocked']),
      defaultLayer('pondering', 'expression', ['eyes-looking-up', 'mouth-small-o']),
      defaultLayer('confused', 'expression', ['mouth-small-o', 'eyebrows-raised']),
      defaultLayer('sad', 'expression', ['mouth-wiggly', 'eyes-crying', 'eyebrows-furrowed']),
      defaultLayer('smitten', 'expression', ['mouth-grin', 'eyes-heart']),
      defaultLayer('dizzy', 'expression', ['mouth-wiggly', 'eyes-dizzy']),
      defaultLayer('wink', 'expression', ['mouth-grin', 'right-closed']),
      defaultLayer('flustered', 'expression', ['mouth-cat', 'eyes-lidded', 'left-closed', 'eyebrows-furrowed']),
      defaultLayer('unimpressed', 'expression', ['mouth-frown', 'eyes-lidded', 'eyebrows-raised']),
    ],
    mask: { x: 100, y: 0, width: 768, height: 680 },
    picks: {
      // eslint-disable-next-line i18next/no-literal-string -- layer, pick and image ids
      initial: { expression: null, state: 'wave' },
      // eslint-disable-next-line i18next/no-literal-string -- layer, pick and image ids
      idle: { expression: null, state: 'rest' },
      // eslint-disable-next-line i18next/no-literal-string -- layer, pick and image ids
      thinking: { expression: 'pondering', state: 'thinking' },
    },
    voice: DEFAULT_MASCOT_VOICE,
    transition: DEFAULT_MASCOT_TRANSITION,
  };
}

/**
 * The images to draw, bottom first: the base, then each active layer's images in list order. Initial and
 * thinking draw their pick's two layers. Answering draws the AI's expression when one is set, else the Idle
 * expression, plus the Idle state. A disabled layer is never active.
 */
export function composeMascot(rig: MascotRig, phase: MascotPhase, aiExpression: string | null): readonly MascotImageRef[] {
  // eslint-disable-next-line i18next/no-literal-string -- layer, pick and image ids
  const pick = rig.picks[phase === 'answering' ? 'idle' : phase];
  const expression = phase === 'answering' && aiExpression !== null ? aiExpression : pick.expression;
  return drawLayers(rig, [expression, pick.state]);
}

/** The Initial look with `expression` in place of the Initial pick's own; null keeps the pick's. */
export function composeInitialWith(rig: MascotRig, expression: string | null): readonly MascotImageRef[] {
  const pick = rig.picks.initial;
  return drawLayers(rig, [expression ?? pick.expression, pick.state]);
}

const drawLayers = (rig: MascotRig, activeIds: readonly (string | null)[]): readonly MascotImageRef[] => {
  const active = new Set(activeIds);
  return [rig.base, ...rig.layers.filter((row) => row.enabled && active.has(row.id)).flatMap((row) => row.images)];
};

export interface MascotPickWarning {
  readonly pick: MascotPickName;
  readonly slot: keyof MascotPick;
  readonly layerId: string;
  readonly problem: 'disabled' | 'missing';
}

// eslint-disable-next-line no-restricted-syntax -- layer, pick and image ids
const PICK_SLOTS: readonly (keyof MascotPick)[] = ['expression', 'state'];

/** Each pick slot that names a disabled layer or a layer the rig does not have. */
export function mascotPickWarnings(rig: MascotRig): readonly MascotPickWarning[] {
  const byId = new Map(rig.layers.map((row) => [row.id, row]));
  return MASCOT_PICK_NAMES.flatMap((pick) => PICK_SLOTS.flatMap((slot): MascotPickWarning[] => {
    const layerId = rig.picks[pick][slot];
    if (layerId === null) return [];
    const row = byId.get(layerId);
    if (!row) return [{ pick, slot, layerId, problem: 'missing' }];
    return row.enabled ? [] : [{ pick, slot, layerId, problem: 'disabled' }];
  }));
}

/** A non-empty string, as every rig id is. */
export const isId = (value: unknown): value is string => typeof value === 'string' && value !== '';
export const isLayerKind = (value: unknown): value is MascotLayerKind => (MASCOT_LAYER_KINDS as readonly unknown[]).includes(value);
const isAssetName = (value: unknown): value is MascotAssetName => (MASCOT_ASSET_NAMES as readonly unknown[]).includes(value);

function parseImageRef(stored: unknown): MascotImageRef | null {
  if (!isRecord(stored)) return null;
  if (stored.kind === 'bundled' && isAssetName(stored.name)) return bundled(stored.name);
  if (stored.kind === 'stored' && isId(stored.id)) return { kind: 'stored', id: stored.id };
  const { id, revision, index } = stored;
  if (stored.kind === 'supporter' && isId(id) && Number.isInteger(revision) && Number.isInteger(index) && (index as number) >= 0) {
    return { kind: 'supporter', id, revision: revision as number, index: index as number };
  }
  return null;
}

function parseLayer(stored: unknown): MascotLayer | null {
  if (!isRecord(stored) || !Array.isArray(stored.images)) return null;
  const { id, name, kind, enabled } = stored;
  if (!isId(id) || typeof name !== 'string' || !isLayerKind(kind) || typeof enabled !== 'boolean') return null;
  const images = stored.images.map(parseImageRef).filter((image): image is MascotImageRef => image !== null);
  return images.length === stored.images.length ? { id, name, kind, enabled, images } : null;
}

/** Good layers in order; a bad layer and a repeated id drop. */
function parseLayers(stored: unknown[]): MascotLayer[] {
  const seen = new Set<string>();
  return stored.flatMap((entry) => {
    const row = parseLayer(entry);
    if (!row || seen.has(row.id)) return [];
    seen.add(row.id);
    return [row];
  });
}

/**
 * The mascot image store ids a stored rig references, as {@link parseMascotRig} would read them. It never reads
 * the default rig, so a worker can call it with no catalog loaded.
 */
export function storedRigImageIds(stored: unknown): string[] {
  if (!isRecord(stored)) return [];
  const refs = [parseImageRef(stored.base), ...(Array.isArray(stored.layers) ? parseLayers(stored.layers) : []).flatMap((row) => row.images)];
  return [...new Set(refs.flatMap((ref) => (ref?.kind === 'stored' ? [ref.id] : [])))];
}

const isSlot = (value: unknown): value is string | null => value === null || isId(value);

function parsePick(stored: unknown): MascotPick {
  if (!isRecord(stored) || !isSlot(stored.expression) || !isSlot(stored.state)) return NO_PICK;
  return { expression: stored.expression, state: stored.state };
}

const isSize = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const isOffset = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** A stored Mask, or null for a value that is not one. */
export function parseMask(stored: unknown): MascotMask | null {
  if (!isRecord(stored)) return null;
  const { x, y, width, height } = stored;
  return isOffset(x) && isOffset(y) && isSize(width) && isSize(height) ? { x, y, width, height } : null;
}

/**
 * A stored rig, read field by field. A bad layer drops and the others stay; a bad or missing pick clears; a
 * bad Mask reads as the whole base; any other bad or missing field takes the default rig's. A value that is
 * not an object reads as the default rig.
 */
export function parseMascotRig(stored: unknown): MascotRig {
  const fallback = defaultMascotRig();
  if (!isRecord(stored)) return fallback;
  const picks = isRecord(stored.picks) ? stored.picks : {};
  return {
    base: parseImageRef(stored.base) ?? fallback.base,
    layers: Array.isArray(stored.layers) ? parseLayers(stored.layers) : fallback.layers,
    mask: parseMask(stored.mask),
    picks: { initial: parsePick(picks.initial), idle: parsePick(picks.idle), thinking: parsePick(picks.thinking) },
    voice: typeof stored.voice === 'string' ? stored.voice : fallback.voice,
    transition: parseMascotTransition(stored.transition),
  };
}
