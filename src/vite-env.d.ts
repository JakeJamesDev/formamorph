/// <reference types="vite/client" />

/** `true` makes the Steam build (src/lib/featureFlags.ts). */
interface ImportMetaEnv {
  readonly VITE_STEAM_BUILD?: string;
}

// Injected by Vite (see vite.config.js `define`) from package.json's version.
declare const __APP_VERSION__: string;

// Injected by Vite (see vite.config.js `define`) from the FORMAMORPH_BUILD env: build-type class
// ('portable' | 'installed' | 'web'), empty for a local/dev build.
declare const __BUILD_TARGET__: string;
/** The build's `FORMAMORPH_AVATARS` value. */
declare const __AVATAR_SET__: string;

/** The installed version's Release Summary markdown, or null when `docs/whats-new/` has none (vite.config.js). */
declare module 'virtual:whats-new-summary' {
  const text: string | null;
  export default text;
}

/** The build-time summary of each shipped language other than English (scripts/catalog/languageSummaryPlugin.mjs). */
declare module 'virtual:language-summary' {
  const summaries: Record<string, import('@/i18n/languageSummary').LanguageSummary>;
  export default summaries;
}

/** The Recent Changes tab's markdown: bold leads for the installed version and the two releases before it. */
declare module 'virtual:whats-new-recent' {
  const text: string;
  export default text;
}

/**
 * The community server's address, in each build mode.
 *
 * Declared because `vite/client` types every `VITE_` name as `any` through an index signature, and the
 * one module that reads these annotates a `string` — an annotation that would launder anything. The
 * rest of the `VITE_DEFAULT_*` settings still come through the index signature; they are read as text
 * and parsed at their own call sites.
 */
interface ImportMetaEnv {
  readonly VITE_API_URL_DEV: string;
  readonly VITE_API_URL_PROD: string;
  /** DEV only: the `#dev?…` query a launch entry lands on (see `devRouter.ts`). */
  readonly VITE_DEV_ROUTE?: string;
  /** DEV only: hold HMR updates until the page applies them (see `heldUpdatesBanner.ts`). */
  readonly VITE_FM_HOLD_UPDATES?: string;
  /** The Character Mentions model manifest, in place of the published one. */
  readonly VITE_COREF_MANIFEST_URL?: string;
}
