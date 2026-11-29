/** DEV only: serves a canned catalog with every other listing in a newer format while the dev route has `fixture=newerFormat`. */
import { getDevRoute } from '@/lib/devRouter';
import WorldStorageService, { type CatalogFetch } from '@/services/WorldStorageService';
import type { CatalogKind } from '@/lib/catalogKinds';
import { READABLE_FORMATS } from '@/lib/contentFormat';

const FIXTURE = 'newerFormat';

const swatch = (from: string, to: string): string => `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">`
  + `<stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`
  + `<rect width="160" height="90" fill="url(#g)"/></svg>`,
)}`;

const NAMES = ['Sedge Landing', 'Lanterns Over the Marsh', 'The Glass Archive', 'Salt and Cinder'];
const ART = [swatch('#3b6e8f', '#a7c4a0'), swatch('#8f3b5a', '#e0b060'), swatch('#2f4858', '#86bbd8'), swatch('#5b3f8f', '#d0a0e0')];

/** Four listings per kind; the first and third need a newer app. */
const rows = (kind: Exclude<CatalogKind, 'model'>) => NAMES.map((name, at) => ({
  id: `dev-format-${kind}-${at}`,
  name,
  kind,
  format: at % 2 ? READABLE_FORMATS[kind] : READABLE_FORMATS[kind] + 1,
  description: 'A drowned coastal town, and the ferry that still crosses it at night.',
  thumbnail: ART[at],
  author: { id: 'dev-author', username: 'wren_hallow' },
  tags: ['Mystery', 'Coastal'],
  downloads: 12 + at,
  comment_count: at,
  created_at: '2026-08-01T12:00:00.000Z',
  updated_at: `2026-08-0${4 - at}T12:00:00.000Z`,
}));

async function fetchDevCatalog(): Promise<CatalogFetch> {
  // No tag, so the next fetch after the fixture ends reads the server's own catalog.
  return { status: 'fresh', data: [...rows('world'), ...rows('entity')], tag: null, anonymousLikes: false };
}

let stubbed = false;

/** Shadows `fetchCatalog` while the route asks for it; deleting the shadow restores it. */
function sync(): void {
  const wanted = getDevRoute()?.fixture === FIXTURE;
  if (wanted === stubbed) return;
  if (wanted) Object.assign(WorldStorageService, { fetchCatalog: fetchDevCatalog });
  // Another fixture's shadow may have replaced this one; leave that in place.
  else if (Object.getOwnPropertyDescriptor(WorldStorageService, 'fetchCatalog')?.value === fetchDevCatalog) {
    delete (WorldStorageService as Partial<typeof WorldStorageService>).fetchCatalog;
  }
  stubbed = wanted;
}

/** Watches the dev route for `fixture=newerFormat`. A no-op outside DEV. */
export function installDevNewerFormatStub(): void {
  if (!import.meta.env.DEV) return;
  sync();
  window.addEventListener('hashchange', sync);
}
