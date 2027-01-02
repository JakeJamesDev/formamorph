// Type-only: the font tuning shape lives with its clamping and CSS mapping in lib/fontTuning.
import type { FontTuning, FontTuningMap } from '@/lib/fontTuning';
import type { ConnectionStyle } from '@/lib/canvasEdgePath';
import type { TravelView } from '@/lib/travelPrefs';
import { i18n } from '@/i18n/instance';

// Built-in endpoint defaults, behind the read-only default preset. Each honors its VITE_DEFAULT_* override.
// Kept out of SettingsContext so that file only exports components/hooks (react-refresh).
// The default preset sends here on both platforms; the desktop engine is its own preset (BUILTIN_ENGINE_PRESET_ID).
// Written as a base URL (normalizeEndpointUrl completes it), matching the shape every server's docs hand out.
// The preset is the Demo AI only while the build does not override DEFAULT_ENDPOINT.
// A direct env check, so the Steam build compiles the address out.
export const HOSTED_ENDPOINT = import.meta.env.VITE_STEAM_BUILD === 'true' ? '' : 'https://api.lyonade.net/v1';
export const DEFAULT_ENDPOINT = import.meta.env.VITE_DEFAULT_ENDPOINT || HOSTED_ENDPOINT;
export const DEFAULT_API_TOKEN = import.meta.env.VITE_DEFAULT_API_TOKEN || '';
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_MODEL_NAME = import.meta.env.VITE_DEFAULT_MODEL_NAME || 'default';
export const DEFAULT_MAX_TOKENS = parseInt(import.meta.env.VITE_DEFAULT_MAX_TOKENS) || 1024;
// 10750 matches the default endpoint's reported max_model_len (api.lyonade.net), so the locked
// value while "Use Custom Endpoint" is off reflects that endpoint's real limit.
export const DEFAULT_CONTEXT_WINDOW = parseInt(import.meta.env.VITE_DEFAULT_CONTEXT_WINDOW) || 10750;

// Desktop bundled-model runtime (used only when the local engine is active). Context size doubles as the
// engine's KV-cache budget (VRAM) and the app's prompt window. GPU layers: null = auto-offload all that
// fit, 0 = CPU-only, N = that many layers. Flash attention trades a little compatibility for less KV-cache
// VRAM + speed. Defaults match engineOptions in electron/main.cjs so no needless reload on boot.
export const DEFAULT_LOCAL_CONTEXT_SIZE = 8192;
// GPU layers: two sentinels + a literal count. AUTO offloads as many layers as fit VRAM (never OOMs); MAX
// offloads every layer of any model (multi-GPU auto-splits); 0..LOCAL_GPU_LAYERS_MAX = a fixed partial count.
// Sentinels are kept as numbers so the setting/IPC stay numeric; mirrored in electron/llmEngine.cjs + main.cjs.
export const GPU_LAYERS_AUTO = -1;
export const GPU_LAYERS_MAX = -2;
// Upper bound of the Custom-count slider (llama.cpp clamps to the model's real layer count).
export const LOCAL_GPU_LAYERS_MAX = 64;
// Default = Auto: safe for any downloaded model (fits VRAM instead of erroring or under-offloading).
export const DEFAULT_LOCAL_GPU_LAYERS = GPU_LAYERS_AUTO;
// On by default: mature and widely supported (modern llama.cpp auto-enables it), cuts KV-cache VRAM — which
// matters most now that parallel slots split the cache. Only truly old/unsupported backends need it off.
export const DEFAULT_LOCAL_FLASH_ATTENTION = true;
// How many requests the bundled engine decodes at once (llama-server slots). With the unified KV cache they
// share one contextSize pool; without it each slot holds a full contextSize, so the cache is N times larger.
export const LOCAL_PARALLEL_REQUESTS_MAX = 8;
export const DEFAULT_LOCAL_PARALLEL_REQUESTS = 2;
// On by default, as in LM Studio: parallel requests share one contextSize pool, so extra slots cost no extra
// VRAM. Off gives every slot a full contextSize (--kv-unified left out, -c = contextSize × slots).
export const DEFAULT_LOCAL_UNIFIED_KV_CACHE = true;
// Precision of the context's K and V halves (llama-server -ctk / -ctv). Lower precision shrinks the context
// for a little quality; a quantized V needs Flash Attention. Mirrors CACHE_TYPES in electron/cacheTypes.cjs.
export type LocalCacheType = 'f16' | 'q8_0' | 'q4_0';
export const LOCAL_CACHE_TYPES: { value: LocalCacheType; label: string }[] = [
  // eslint-disable-next-line no-restricted-syntax -- a llama.cpp cache type name
  { value: 'f16', label: 'F16' },
  { value: 'q8_0', label: 'Q8_0' },
  { value: 'q4_0', label: 'Q4_0' },
];
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_LOCAL_K_CACHE_TYPE: LocalCacheType = 'f16';
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_LOCAL_V_CACHE_TYPE: LocalCacheType = 'f16';
// Off keeps the context on the GPU (llama-server -nkvo left out); on moves it to system RAM.
export const DEFAULT_LOCAL_KV_CACHE_IN_RAM = false;
// What the engine does with a request longer than the context: LM Studio's three policies. Applies to the
// next request with no reload. Mirrors POLICIES in electron/contextOverflow.cjs.
export type LocalContextOverflow = 'truncateMiddle' | 'rollingWindow' | 'stopAtLimit';
export const LOCAL_CONTEXT_OVERFLOW_POLICIES: { value: LocalContextOverflow; label: string }[] = [
  { value: 'truncateMiddle', get label() { return i18n.t(($) => $.shared.settingsOptions.overflow.truncateMiddle); } },
  { value: 'rollingWindow', get label() { return i18n.t(($) => $.shared.settingsOptions.overflow.rollingWindow); } },
  { value: 'stopAtLimit', get label() { return i18n.t(($) => $.shared.settingsOptions.overflow.stopAtLimit); } },
];
export const DEFAULT_LOCAL_CONTEXT_OVERFLOW: LocalContextOverflow = 'truncateMiddle';
// Which GPU the bundled engine runs on, as a device *name* so the choice survives a driver update that
// reorders the adapters. AUTO picks the discrete card and ignores an integrated one — see
// electron/engineDevice.cjs for the policy; the value is only ever resolved to an index in main.
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const LOCAL_GPU_DEVICE_AUTO = 'auto';
// "All GPUs": no pin at all, every visible device in play (llama.cpp multi-GPU splitting). The escape
// hatch for a machine Auto pins. Mirrors ENGINE_DEVICE_ALL in electron/engineDevice.cjs.
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const LOCAL_GPU_DEVICE_ALL = 'all';
export const DEFAULT_LOCAL_GPU_DEVICE = LOCAL_GPU_DEVICE_AUTO;
// Which llama-server build the engine runs. Auto picks CUDA when it is installed and the machine passes
// electron/engineBackend.cjs's rule; Vulkan and CUDA override it. Mirrors ENGINE_BACKENDS there.
export type LocalEngineBackend = 'auto' | 'vulkan' | 'cuda';
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const LOCAL_ENGINE_BACKENDS: readonly LocalEngineBackend[] = ['auto', 'vulkan', 'cuda'];
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_LOCAL_ENGINE_BACKEND: LocalEngineBackend = 'auto';
// On by default: the engine picks an installed model and loads it as soon as anything routes to it, and a
// finished download loads itself. Off leaves loading to the Load button, so VRAM is only spent on demand.
export const DEFAULT_LOCAL_AUTO_LOAD = true;

// Generation sampling for the local model (sent while the local engine is active). Concrete defaults so
// the sliders always show a sensible value rather than a confusing blank.
export const DEFAULT_GEN_TEMPERATURE = 0.7;
export const DEFAULT_GEN_TOP_P = 0.9;
export const DEFAULT_GEN_REPETITION_PENALTY = 1.1;
// Built-in engine sampler defaults: topK 40, minP 0 (disabled).
export const DEFAULT_GEN_TOP_K = 40;
export const DEFAULT_GEN_MIN_P = 0;

// Image generation defaults. There's no shared hosted image server, so these describe a local
// A1111/Forge instance the user runs. Neutral fallbacks keep the built exe generic.
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_IMAGE_PROVIDER = import.meta.env.VITE_DEFAULT_IMAGE_PROVIDER || 'comfyui';
// Blank by default: a blank endpoint falls back to the selected provider's default at call time
// (see resolveImageEndpoint / DEFAULT_ENDPOINT_BY_PROVIDER in lib/imageGen).
export const DEFAULT_IMAGE_ENDPOINT = import.meta.env.VITE_DEFAULT_IMAGE_ENDPOINT || '';
export const DEFAULT_IMAGE_API_TOKEN = import.meta.env.VITE_DEFAULT_IMAGE_API_TOKEN || '';
export const DEFAULT_IMAGE_MODEL = import.meta.env.VITE_DEFAULT_IMAGE_MODEL || '';
// Prepended to every generated prompt (e.g. quality tags). Neutral by default since good tags are
// model-family specific (SDXL vs Pony vs Flux want different things) — the user fills this in.
export const DEFAULT_IMAGE_POSITIVE = import.meta.env.VITE_DEFAULT_IMAGE_POSITIVE || '';
// eslint-disable-next-line no-restricted-syntax -- a default image prompt, which only the image model reads
export const DEFAULT_IMAGE_NEGATIVE = import.meta.env.VITE_DEFAULT_IMAGE_NEGATIVE || 'lowres, bad anatomy, worst quality, low quality, watermark, text';
// Portrait dims are used for character/entity images; landscape for location backgrounds and the world
// thumbnail. Defaults are the standard SDXL portrait/landscape buckets.
export const DEFAULT_IMAGE_PORTRAIT_WIDTH = parseInt(import.meta.env.VITE_DEFAULT_IMAGE_PORTRAIT_WIDTH) || 832;
export const DEFAULT_IMAGE_PORTRAIT_HEIGHT = parseInt(import.meta.env.VITE_DEFAULT_IMAGE_PORTRAIT_HEIGHT) || 1216;
export const DEFAULT_IMAGE_LANDSCAPE_WIDTH = parseInt(import.meta.env.VITE_DEFAULT_IMAGE_LANDSCAPE_WIDTH) || 1216;
export const DEFAULT_IMAGE_LANDSCAPE_HEIGHT = parseInt(import.meta.env.VITE_DEFAULT_IMAGE_LANDSCAPE_HEIGHT) || 832;
export const DEFAULT_IMAGE_STEPS = parseInt(import.meta.env.VITE_DEFAULT_IMAGE_STEPS) || 25;
export const DEFAULT_IMAGE_CFG = parseFloat(import.meta.env.VITE_DEFAULT_IMAGE_CFG) || 7;
// eslint-disable-next-line no-restricted-syntax -- an image sampler id
export const DEFAULT_IMAGE_SAMPLER = import.meta.env.VITE_DEFAULT_IMAGE_SAMPLER || 'Euler a';
// A1111-only: run the ADetailer face/hand-fix pass (requires the extension installed on the server).
export const DEFAULT_IMAGE_ADETAILER = import.meta.env.VITE_DEFAULT_IMAGE_ADETAILER === 'true';
// Rewrite image tags as plain lowercase booru words. Off keeps prompt syntax (weights, NovelAI `{}`/`::`).
export const DEFAULT_IMAGE_CLEAN_TAGS = true;
// Draw a scene image automatically at the end of every turn. Off because the render blocks the next
// action (one GPU). No VITE_DEFAULT_* override — a per-player toggle, not a deployment knob.
export const DEFAULT_SCENE_IMAGE_AUTO = false;
// Draw the current weather behind the panels. A per-player toggle, so no VITE_DEFAULT_* override.
export const DEFAULT_WEATHER_BACKGROUND = true;
// Play a short full-screen effect when the weather changes. A per-player toggle, so no VITE_DEFAULT_* override.
export const DEFAULT_WEATHER_FOREGROUND = true;
// Dress the main menu for the season. A per-player toggle, so no VITE_DEFAULT_* override.
export const DEFAULT_SEASONAL_SCENES = true;
// Background music level, 0 to 1. A per-player setting, so no VITE_DEFAULT_* override.
export const DEFAULT_MUSIC_VOLUME = 1;

// Offer the hard-coded "[Continue the Story]" pseudo-choice beneath the generated ones. 'always' keeps it
// even with the choices request switched off, where it's the only button the panel has left. On because
// it's an accessibility affordance. No VITE_DEFAULT_* override — a per-player toggle, not a deployment knob.
export type ContinueChoiceMode = 'off' | 'on' | 'always';
export const CONTINUE_CHOICE_MODES: { value: ContinueChoiceMode; label: string }[] = [
  { value: 'off', get label() { return i18n.t(($) => $.shared.settingsOptions.continueChoice.off); } },
  { value: 'on', get label() { return i18n.t(($) => $.shared.settingsOptions.continueChoice.on); } },
  { value: 'always', get label() { return i18n.t(($) => $.shared.settingsOptions.continueChoice.always); } },
];
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_CONTINUE_CHOICE: ContinueChoiceMode = 'on';
export const DEFAULT_IMAGE_ATTACHMENTS = false;

// How the narration panel shows the story: one turn per page, or one scrolling list of turns. A per-player
// display preference, never part of a world or save. No VITE_DEFAULT_* override.
export type NarrationLayout = 'pages' | 'chat';
export const NARRATION_LAYOUTS: { value: NarrationLayout; label: string }[] = [
  { value: 'pages', get label() { return i18n.t(($) => $.shared.settingsOptions.narrationLayout.pages); } },
  { value: 'chat', get label() { return i18n.t(($) => $.shared.settingsOptions.narrationLayout.chat); } },
];
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_NARRATION_LAYOUT: NarrationLayout = 'pages';

// Locations Canvas presentation. Per-user editor preferences: they never enter a world export, so no
// VITE_DEFAULT_* override either — nothing about a deployment should decide how one author's canvas draws.
// Snap and the grid are both on so hand placement lines up without anyone opting in.
export const DEFAULT_CANVAS_SNAP = true;
export const DEFAULT_CANVAS_GRID_VISIBLE = true;
// Straight lines are the plainest reading of the map, so curves and elbows are opted into.
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_CANVAS_CONNECTION_STYLE: ConnectionStyle = 'straight';

// The game's side panels on desktop. Per-device layout preferences, so no VITE_DEFAULT_* override.
// Both start docked, so a returning player sees the layout they know.
export const DEFAULT_GAME_LEFT_COLLAPSED = false;
export const DEFAULT_GAME_RIGHT_COLLAPSED = false;
// The story keeps its reading width, centered, until the player picks Full Width.
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_GAME_STORY_WIDTH = 'reading' as const;

// Snap to Others in the Body Layout editor. A per-user editor preference like the canvas ones above.
export const DEFAULT_BODY_LAYOUT_SNAP = true;

// The Change Location dialog's first-open view. A per-player preference like the canvas ones above — the
// dialog thereafter opens on whichever view was used last.
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_TRAVEL_VIEW: TravelView = 'list';

// Preset color themes. Each (except the base) is a full set of token overrides in index.css keyed by a
// `data-theme` attribute on <html>. Adding a theme = a new value here + a matching
// `.light[data-theme="…"]` / `.dark[data-theme="…"]` block in index.css.
export type ThemeColor = 'blue' | 'purple' | 'graphite' | 'rose' | 'bubblegum' | 'forest' | 'monochrome' | 'highcontrast';
// The theme whose tokens live directly in :root/.dark; it applies with NO data-theme attribute.
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const BASE_THEME_COLOR: ThemeColor = 'blue';
// What a fresh install starts on (independent of the base above).
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_THEME_COLOR: ThemeColor = 'graphite';

// Desktop auto-update release channel. 'stable' = only final GitHub releases; 'prerelease' = also betas.
// No VITE_DEFAULT_* override (players get stable out of the box), so no .env.local coupling.
export type UpdateChannel = 'stable' | 'prerelease';
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_UPDATE_CHANNEL: UpdateChannel = 'stable';
export const THEME_COLORS: { value: ThemeColor; label: string }[] = [
  { value: 'graphite', get label() { return i18n.t(($) => $.shared.settingsOptions.themeColor.graphite); } },
  { value: 'purple', get label() { return i18n.t(($) => $.shared.settingsOptions.themeColor.purple); } },
  { value: 'blue', get label() { return i18n.t(($) => $.shared.settingsOptions.themeColor.blue); } },
  { value: 'rose', get label() { return i18n.t(($) => $.shared.settingsOptions.themeColor.rose); } },
  { value: 'bubblegum', get label() { return i18n.t(($) => $.shared.settingsOptions.themeColor.bubblegum); } },
  { value: 'forest', get label() { return i18n.t(($) => $.shared.settingsOptions.themeColor.forest); } },
  { value: 'monochrome', get label() { return i18n.t(($) => $.shared.settingsOptions.themeColor.monochrome); } },
  { value: 'highcontrast', get label() { return i18n.t(($) => $.shared.settingsOptions.themeColor.highcontrast); } },
];

// Fonts (Settings). One shared registry feeds two selectors: the global app Font (Appearance) and the
// Narration Font (Accessibility). All are self-hosted webfonts (see src/fonts.ts); `stack` is the CSS
// family, applied via a CSS variable with the OS stack appended as a glyph fallback (e.g. non-Latin text).
export type FontValue =
  | 'inter' | 'roboto' | 'opensans' | 'lato' | 'montserrat' | 'sourcesans' | 'poppins' | 'jetbrainsmono' // general
  | 'opendyslexic' | 'atkinson' | 'lexend' | 'andika'; // accessibility
// `fsa` overrides the app-wide font-size-adjust target for a font whose apparent size differs at the
// shared x-height (e.g. monospace reads oversized, so it gets a lower target). Omitted = the default.
// `wmax` is the heaviest weight the shipped face can render — the variable axis maximum, or 700 for a
// static face (see src/fonts.ts) — and caps the Customize dialog's bold-weight slider.
// `tuning` is the font's shipped Customize tuning, the baseline its Reset returns to.
export interface FontEntry {
  value: FontValue;
  label: string;
  stack: string;
  /** Whether the shipped face covers Cyrillic. A font without it ends its stack in Inter. */
  cyrillic: boolean;
  a11y?: boolean;
  fsa?: number;
  wmax?: number;
  tuning?: Partial<FontTuning>;
}
// eslint-disable-next-line no-restricted-syntax -- a CSS font stack
export const INTER_STACK ="'Inter Variable', 'Inter'";
export const FONT_LIST: FontEntry[] = [
  // eslint-disable-next-line no-restricted-syntax -- a font's proper name and its CSS font stack
  { value: 'inter', label: 'Inter', cyrillic: true, stack: INTER_STACK, wmax: 900 },
  // eslint-disable-next-line no-restricted-syntax -- a font's proper name and its CSS font stack
  { value: 'roboto', label: 'Roboto', cyrillic: true, stack: "'Roboto'" },
  // eslint-disable-next-line no-restricted-syntax -- a font's proper name and its CSS font stack
  { value: 'opensans', label: 'Open Sans', cyrillic: true, stack: "'Open Sans Variable', 'Open Sans'", wmax: 800 },
  // eslint-disable-next-line no-restricted-syntax -- a font's proper name and its CSS font stack
  { value: 'lato', label: 'Lato', cyrillic: false, stack: `'Lato', ${INTER_STACK}` },
  // eslint-disable-next-line no-restricted-syntax -- a font's proper name and its CSS font stack
  { value: 'montserrat', label: 'Montserrat', cyrillic: true, stack: "'Montserrat Variable', 'Montserrat'", wmax: 900 },
  // eslint-disable-next-line no-restricted-syntax -- a font's proper name and its CSS font stack
  { value: 'sourcesans', label: 'Source Sans 3', cyrillic: true, stack: "'Source Sans 3 Variable', 'Source Sans 3'", wmax: 900 },
  // eslint-disable-next-line no-restricted-syntax -- a font's proper name and its CSS font stack
  { value: 'poppins', label: 'Poppins', cyrillic: false, stack: `'Poppins', ${INTER_STACK}` },
  // Its 600 reads too light for markdown bold (ink coverage +24% at 800), so it ships pre-tuned.
  // eslint-disable-next-line no-restricted-syntax -- a font's proper name and its CSS font stack
  { value: 'jetbrainsmono', label: 'JetBrains Mono', cyrillic: true, stack: "'JetBrains Mono Variable', 'JetBrains Mono', monospace", fsa: 0.48, wmax: 800, tuning: { boldWeight: 800 } },
  // eslint-disable-next-line no-restricted-syntax -- a font's proper name and its CSS font stack
  { value: 'opendyslexic', label: 'OpenDyslexic', cyrillic: false, stack: `'OpenDyslexic', ${INTER_STACK}`, a11y: true },
  // eslint-disable-next-line no-restricted-syntax -- a font's proper name and its CSS font stack
  { value: 'atkinson', label: 'Atkinson Hyperlegible', cyrillic: false, stack: `'Atkinson Hyperlegible', ${INTER_STACK}`, a11y: true },
  // eslint-disable-next-line no-restricted-syntax -- a font's proper name and its CSS font stack
  { value: 'lexend', label: 'Lexend', cyrillic: false, stack: `'Lexend Variable', 'Lexend', ${INTER_STACK}`, a11y: true, wmax: 900 },
  // eslint-disable-next-line no-restricted-syntax -- a font's proper name and its CSS font stack
  { value: 'andika', label: 'Andika', cyrillic: true, stack: "'Andika'", a11y: true },
];
/** CSS family stack for a font value, or '' if unknown/sentinel. */
export const fontStack = (value: string): string => FONT_LIST.find((f) => f.value === value)?.stack ?? '';

// Normalize apparent size across fonts by pinning x-height to this target (≈ the system UI font).
export const DEFAULT_FONT_SIZE_ADJUST = 0.52;
/** The font-size-adjust target for a font value — its `fsa` override, else the default. */
export const fontSizeAdjust = (value: string): number => FONT_LIST.find((f) => f.value === value)?.fsa ?? DEFAULT_FONT_SIZE_ADJUST;

// Static faces ship regular through bold only; a variable face declares its own axis maximum.
export const DEFAULT_FONT_WEIGHT_MAX = 700;
// The OS stack has no shipped face to cap, and the browser synthesizes what it lacks.
export const SYSTEM_FONT_WEIGHT_MAX = 900;
/** The heaviest weight a font value can render — its `wmax`, the OS ceiling for `system`, else 700. */
export const fontWeightMax = (value: string): number =>
  value === 'system' ? SYSTEM_FONT_WEIGHT_MAX : (FONT_LIST.find((f) => f.value === value)?.wmax ?? DEFAULT_FONT_WEIGHT_MAX);
// Saved per-font tunings start empty: every font runs on its registry `tuning` until one is customized.
export const DEFAULT_FONT_TUNINGS: FontTuningMap = {};
/** The font's shipped Customize tuning, as authored (unclamped) — see `fontTuningDefaults`. */
export const fontShippedTuning = (value: string): Partial<FontTuning> => FONT_LIST.find((f) => f.value === value)?.tuning ?? {};

// The OS sans stack: both the `system` default (in index.css `:root`) and the fallback appended to a webfont.
// eslint-disable-next-line no-restricted-syntax -- a CSS font stack
export const SYSTEM_FONT_STACK = "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

// Global app font: `system` = the OS stack (default, ships no font).
export type FontChoice = 'system' | FontValue;
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_FONT: FontChoice = 'system';
export const FONT_OPTIONS = [{ value: 'system', get label() { return i18n.t(($) => $.shared.settingsOptions.fontSystem); }, cyrillic: true, stack: '' }, ...FONT_LIST];

// Narration font: `global` = inherit the app font (default). Same registry otherwise.
export type NarrationFont = 'global' | FontValue;
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_NARRATION_FONT: NarrationFont = 'global';
export const NARRATION_FONT_OPTIONS = [{ value: 'global', get label() { return i18n.t(($) => $.shared.settingsOptions.narrationFontGlobal); }, cyrillic: true, stack: '' }, ...FONT_LIST];

// Narration reading controls (Accessibility). Scale multiplies the inherited story text size (1 = no
// change); line-height 1.5 matches the base. Both apply only to the story reading pane.
export const DEFAULT_NARRATION_SCALE = 1;
export const DEFAULT_NARRATION_LINE_HEIGHT = 1.5;

// Quoted speech in the story text takes the theme's `--dialogue` color. On by default: a new player gets
// the benefit before finding the setting, and every theme defines the token for both modes.
export const DEFAULT_QUOTE_COLOR = true;
// Quoted speech in italic, independent of the color. Off by default: italic is a stronger change to the page.
export const DEFAULT_QUOTE_ITALIC = false;
// A custom quote color per mode, as `#rrggbb`. Unset (null) follows the theme's `--dialogue` token.
export const DEFAULT_QUOTE_COLOR_LIGHT: string | null = null;
export const DEFAULT_QUOTE_COLOR_DARK: string | null = null;

// Character Mentions: off until the player turns it on, since it downloads a model (Q4). Auto lets the probe
// pick the model (Q5).
export const DEFAULT_CHARACTER_MENTIONS = false;
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const CHARACTER_MENTIONS_MODELS = ['auto', 'big', 'small'] as const;
export type CharacterMentionsModel = (typeof CHARACTER_MENTIONS_MODELS)[number];
// eslint-disable-next-line no-restricted-syntax -- a setting id
export const DEFAULT_CHARACTER_MENTIONS_MODEL: CharacterMentionsModel = 'auto';
// Sending corrections to the training corpus is opt-in per account (Q9, Q60): the id of the account that opted in.
export const DEFAULT_CONTRIBUTE_CORRECTIONS: string | null = null;

// The global Tools switch. On sends each prompt its offered Tools; each Tool is still opt-in.
export const DEFAULT_TOOLS_ENABLED = true;
// The World Editor's Autosave. Off saves only on Save and Ctrl+S.
export const DEFAULT_EDITOR_AUTO_SAVE = true;
// The Daily Send that counts this install as active. Off sends nothing.
export const DEFAULT_DAILY_SEND_ENABLED = true;
// How many auto backups this install keeps. 0 is Off, which makes none.
export const DEFAULT_AUTO_BACKUPS_KEPT = 2;
export const MAX_AUTO_BACKUPS_KEPT = 7;
export const clampAutoBackupsKept = (count: number) => Math.min(MAX_AUTO_BACKUPS_KEPT, Math.max(0, count));
// Seconds the World Editor waits after the last change before an autosave. The slider spans the min and max.
export const DEFAULT_EDITOR_AUTO_SAVE_IDLE_S = 30;
export const MIN_EDITOR_AUTO_SAVE_IDLE_S = 10;
export const MAX_EDITOR_AUTO_SAVE_IDLE_S = 300;
export const EDITOR_AUTO_SAVE_IDLE_STEP_S = 10;
export const clampEditorAutoSaveIdle = (seconds: number) =>
  Math.min(MAX_EDITOR_AUTO_SAVE_IDLE_S, Math.max(MIN_EDITOR_AUTO_SAVE_IDLE_S, seconds));
// Whether a request limits its memories, and to how many. The opening and the newest two always go in.
export const DEFAULT_LIMIT_MEMORIES = true;
export const DEFAULT_MEMORY_LIMIT = 100;
export const MIN_MEMORY_LIMIT = 3;
export const clampMemoryLimit = (count: number) => Math.max(MIN_MEMORY_LIMIT, count);
// The share of the memories that goes to the ones most relevant to the action. 0 is all newest. Above 0, the game
// downloads the embedding model when a story opens.
export const DEFAULT_MEMORY_PRIORITY = 0.5;
// Whether dictionary entries also activate by meaning. Uses the same model.
export const DEFAULT_SEMANTIC_LORE = true;
// Whether the AI measures how much story time each turn takes. Off, a turn costs the Time Per Turn setting.
export const DEFAULT_AI_CLOCK = true;
// How many entries of its own diary a character's motivation request carries.
export const DEFAULT_DIARY_ENTRY_LIMIT = 5;
export const MIN_DIARY_ENTRY_LIMIT = 1;
export const clampDiaryEntryLimit = (count: number) => Math.max(MIN_DIARY_ENTRY_LIMIT, count);
// The share of that limit that goes to the entries most relevant to the action. 0 is all newest.
export const DEFAULT_DIARY_PRIORITY = 0;
// What an install with the older Diary Recall switch on starts from: three newest and two relevant entries of five.
export const DIARY_RECALL_PRIORITY = 0.5;
// Calls one Tool may make per request when the Tool sets no limit of its own.
export const DEFAULT_TOOL_CALL_LIMIT = 4;
