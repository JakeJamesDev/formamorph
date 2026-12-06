import { i18n } from '@/i18n/instance';
import type { CatalogKind } from '@/lib/catalogKinds';
import { formatNumber } from '@/i18n/formatLocale';
import { dataUrlBytes } from '@/lib/imageBytes';

/**
 * The one place the client states a publish limit. Mirrors the server's per-kind content caps, so the
 * client never refuses what the server would accept and never accepts what the server would refuse.
 */
export const PUBLISH_LIMITS: Record<CatalogKind, number> = {
  world: 100 * 1024 * 1024,
  entity: 25 * 1024 * 1024,
  dictionary: 5 * 1024 * 1024,
  model: 64 * 1024 * 1024,
  // Counted in decoded image bytes, not JSON length; the publish flow measures it that way.
  mascot: 10 * 1024 * 1024,
  prompt: 1024 * 1024,
};

/** The server's own measure: the UTF-8 byte length of the content's compact JSON serialization. */
export function measurePublishBytes(content: unknown): number {
  return new TextEncoder().encode(JSON.stringify(content)).length;
}

/** A Mascot's measure: the decoded bytes of every data-URL image in its card, not the JSON length. */
export function measureMascotBytes(content: unknown): number {
  const images = (content as { images?: unknown } | null)?.images;
  if (!Array.isArray(images)) return 0;
  return images.reduce<number>((sum, image) => sum + (typeof image === 'string' ? dataUrlBytes(image) : 0), 0);
}

export type PublishSizeBand = 'green' | 'amber' | 'red';

/** Where bytes sit against a kind's limit: the band to color it, and the ratio to fill it, clamped so an
 *  over-limit item never overflows the bar. */
export function publishSizeBand(bytes: number, limit: number): { band: PublishSizeBand; ratio: number } {
  const ratio = limit > 0 ? bytes / limit : 0;
  const band: PublishSizeBand = ratio >= 0.9 ? 'red' : ratio >= 0.6 ? 'amber' : 'green';
  return { band, ratio: Math.min(ratio, 1) };
}

/** "12.4 MB", "100 MB" — 1024-based, one decimal, a whole number bare, so it agrees with the server's own "100MB" wording. */
export function formatPublishBytes(bytes: number): string {
  const size = formatNumber(Number((bytes / (1024 * 1024)).toFixed(1)), { maximumFractionDigits: 1 });
  return i18n.t(($) => $.game.publishLimits.megabytes, { size });
}

/** The refusal message: kind label, its size, and its limit — "World is 105.3 MB, over the 100 MB publish limit." */
export function publishLimitRefusal(kind: CatalogKind, bytes: number): string {
  const values = { size: formatPublishBytes(bytes), limit: formatPublishBytes(PUBLISH_LIMITS[kind]) };
  switch (kind) {
    case 'world': return i18n.t(($) => $.game.publishLimits.refusal.world, values);
    case 'entity': return i18n.t(($) => $.game.publishLimits.refusal.entity, values);
    case 'dictionary': return i18n.t(($) => $.game.publishLimits.refusal.dictionary, values);
    case 'model': return i18n.t(($) => $.game.publishLimits.refusal.model, values);
    case 'mascot': return i18n.t(($) => $.game.publishLimits.refusal.mascot, values);
    case 'prompt': return i18n.t(($) => $.game.publishLimits.refusal.prompt, values);
  }
}
