/**
 * The Mascot card as a file. Export draws the Initial look into a WebP and embeds the card data in its
 * metadata, as the entity card does. Import reads the data back, stores every image, and only then gives the
 * rig, so a failure leaves the store as it was.
 */
import { i18n } from '@/i18n/instance';
import { embedEntityCard, readEntityCard } from '@/lib/entityCard';
import { bytesToDataUrl, dataUrlMime, dataUrlToBuffer } from '@/lib/imageBytes';
import { APP_VERSION } from '@/lib/version';
import { composeInitialWith, mascotImageKey, type MascotImageRef, type MascotRig } from './mascot';
import { mascotAssetUrl } from './mascotAssets';
import {
  notAMascotCard, buildMascotCardData, isMascotCardImage, mascotRigFromCard, parseMascotCardData, type MascotCardData,
} from './mascotCard';
import { addMascotImage, deleteMascotImage, getMascotImage } from './mascotImageStore';
import { mascotImageRefs } from './mascotRigEdits';

export const MASCOT_CARD_FILE_NAME = 'mascot.webp';

/** An encoded WebP and its pixel size. */
export interface RenderedCardImage {
  readonly bytes: Uint8Array;
  readonly width: number;
  readonly height: number;
}

export interface MascotCardExportDeps {
  /** The images drawn bottom first, each stretched to the first one's size, as a WebP. */
  readonly render: (layers: readonly Blob[]) => Promise<RenderedCardImage>;
  readonly appVersion: string;
}

/** The store calls an import makes. */
export interface MascotCardStore {
  readonly add: (blob: Blob) => Promise<string>;
  readonly remove: (id: string) => Promise<void>;
}

const missingImage = () => i18n.t(($) => $.game.formaquestion.card.missingImage);
const supporterImage = () => i18n.t(($) => $.game.formaquestion.card.supporterImage);
const unreadableImage = () => i18n.t(($) => $.game.formaquestion.card.unreadableImage);

async function readRigImage(ref: MascotImageRef): Promise<Blob> {
  // Supporter layers never become a Blob, so a card can't carry them.
  if (ref.kind === 'supporter') throw new Error(supporterImage());
  if (ref.kind === 'stored') {
    const blob = await getMascotImage(ref.id);
    if (!blob) throw new Error(missingImage());
    return blob;
  }
  const response = await fetch(mascotAssetUrl(ref.name));
  if (!response.ok) throw new Error(missingImage());
  return response.blob();
}

function decodeImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  const image = new Image();
  const origin = new Error(unreadableImage());
  return new Promise<HTMLImageElement>((resolve, reject) => {
    image.onload = () => resolve(image);
    image.onerror = () => reject(origin);
    image.src = url;
  }).finally(() => URL.revokeObjectURL(url));
}

/** Draws the layers on a canvas at the first one's natural size and encodes it as a WebP. */
export async function renderMascotLayers(layers: readonly Blob[]): Promise<RenderedCardImage> {
  const images = await Promise.all(layers.map(decodeImage));
  const width = images[0]?.naturalWidth ?? 0;
  const height = images[0]?.naturalHeight ?? 0;
  if (width === 0 || height === 0) throw new Error(unreadableImage());
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not draw the mascot card.');
  for (const image of images) context.drawImage(image, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp'));
  // A browser without a WebP encoder falls back to PNG, which has no slot for the card data.
  if (!blob || blob.type !== 'image/webp') throw new Error('Could not encode the mascot card as WebP.');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height };
}

const DEFAULT_EXPORT: MascotCardExportDeps = { render: renderMascotLayers, appVersion: APP_VERSION };

/**
 * The card data of the mascot `name`, with the rendered Initial look. Every image is read in full. A given
 * `expression` layer is drawn in place of the Initial pick's own.
 */
export async function buildMascotCardWithLook(
  name: string, rig: MascotRig, overrides: Partial<MascotCardExportDeps> = {}, { expression = null }: { expression?: string | null } = {},
): Promise<{ card: MascotCardData; look: RenderedCardImage }> {
  const deps = { ...DEFAULT_EXPORT, ...overrides };
  const distinct = [...new Map(mascotImageRefs(rig).map((ref) => [mascotImageKey(ref), ref])).values()];
  const blobs = new Map(await Promise.all(distinct.map(async (ref) => [mascotImageKey(ref), await readRigImage(ref)] as const)));
  const data = new Map(await Promise.all([...blobs].map(async ([key, blob]) => [key, bytesToDataUrl(new Uint8Array(await blob.arrayBuffer()), blob.type)] as const)));
  if (![...data.values()].every(isMascotCardImage)) throw new Error(unreadableImage());
  const card = buildMascotCardData(name, rig, (ref) => data.get(mascotImageKey(ref))!, deps.appVersion);
  const look = await deps.render(composeInitialWith(rig, expression).map((ref) => blobs.get(mascotImageKey(ref))!));
  return { card, look };
}

const cardFile = (card: MascotCardData, look: RenderedCardImage): Blob =>
  new Blob([embedEntityCard(look.bytes, JSON.stringify(card), { w: look.width, h: look.height })], { type: 'image/webp' });

/** The card of the mascot `name`: a WebP of its Initial look carrying its name and the whole rig, every image in full. */
export async function exportMascotCard(name: string, rig: MascotRig, overrides: Partial<MascotCardExportDeps> = {}): Promise<Blob> {
  const { card, look } = await buildMascotCardWithLook(name, rig, overrides);
  return cardFile(card, look);
}

/** The card file of card data already in hand, such as a listing's: its Initial look is drawn from the card's own images. */
export async function mascotCardFileFromData(card: MascotCardData, overrides: Partial<Pick<MascotCardExportDeps, 'render'>> = {}): Promise<Blob> {
  const render = overrides.render ?? renderMascotLayers;
  // Each image's id is its own data URL, so the Initial draw list names the pixels to draw.
  const drawn = composeInitialWith(mascotRigFromCard(card, card.images), null).flatMap((ref) => (ref.kind === 'stored' ? [ref.id] : []));
  return cardFile(card, await render(await Promise.all(drawn.map(dataUrlBlob))));
}

/** The card data a file carries. Throws, naming the problem, on any file that is not a whole card. */
export async function readMascotCard(file: Blob): Promise<MascotCardData> {
  const json = readEntityCard(new Uint8Array(await file.arrayBuffer()));
  if (json === null) throw new Error(notAMascotCard());
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('This mascot card is corrupted.');
  }
  return parseMascotCardData(raw);
}

const dataUrlBlob = async (data: string): Promise<Blob> => new Blob([await dataUrlToBuffer(data)], { type: dataUrlMime(data) });

const DEFAULT_STORE: MascotCardStore = { add: addMascotImage, remove: deleteMascotImage };

/** Stores each of the card's images and gives the rig that names them. A failed store removes what this call added, then throws. */
export async function storeMascotCard(card: MascotCardData, store: MascotCardStore = DEFAULT_STORE): Promise<MascotRig> {
  const ids: string[] = [];
  try {
    for (const data of card.images) ids.push(await store.add(await dataUrlBlob(data)));
  } catch (cause: unknown) {
    await Promise.allSettled(ids.map((id) => store.remove(id)));
    throw cause;
  }
  return mascotRigFromCard(card, ids);
}
