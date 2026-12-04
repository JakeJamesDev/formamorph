import { ENGLISH } from '@/i18n/siteStart';

// `/`, `/<tag>/`, and the dev preview's `/landing/` and `/landing/<tag>/`.
const LANDING_PATH = /^\/(?:landing\/)?(?:([^/]+)\/)?$/;

/**
 * The landing page root a path is: `/` for English, `/<tag>/` for another shipped language, or null for any
 * other page, an unknown prefix included.
 */
export function landingRootOf(pathname: string, shipped: readonly string[]): string | null {
  const match = LANDING_PATH.exec(pathname);
  if (!match) return null;
  const tag = match[1];
  if (tag === undefined) return '/';
  return tag !== ENGLISH && shipped.includes(tag) ? `/${tag}/` : null;
}
