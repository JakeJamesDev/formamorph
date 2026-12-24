// Curated GGUF models the desktop build can download and run locally, grouped by the VRAM tier they
// comfortably fit (weights + a working context). URLs, sizes, release dates, and download snapshots verified
// against the Hugging Face API. Licenses are informational hints — vet before shipping. The engine
// (electron/llmEngine.cjs) can load any GGUF; this is just the offered set.
//
// Eligibility: entries are judged per-model on measured quality, not on carrying a roleplay-finetune label.
// General decensored models are eligible — a controlled probe (same base, RP finetune vs decensored-only)
// found no willingness or prose advantage from RP-tuning; tier and per-model quality dominated. Screen a
// candidate before adding it: `npm run screen -- --model <label>` (testing/baseline/GATE-PROBE.md).
// Every entry below happens to be an RP finetune — that's history, not a requirement.

import { i18n } from '@/i18n/instance';
import { formatDate, formatNumber } from '@/i18n/formatLocale';

export type VramTier = 'tier4' | 'tier8' | 'tier16' | 'unlimited';

export const VRAM_TIERS: { value: VramTier; label: string; maxMB: number }[] = [
  { value: 'tier4', get label() { return i18n.t(($) => $.game.localModels.tiers.tier4); }, maxMB: 4500 },
  { value: 'tier8', get label() { return i18n.t(($) => $.game.localModels.tiers.tier8); }, maxMB: 8500 },
  { value: 'tier16', get label() { return i18n.t(($) => $.game.localModels.tiers.tier16); }, maxMB: 16500 },
  { value: 'unlimited', get label() { return i18n.t(($) => $.game.localModels.tiers.unlimited); }, maxMB: Infinity },
];

/** Highest tier whose models comfortably fit the given total VRAM (MB); used to auto-select the tab. */
export function tierForVram(totalMB: number): VramTier {
  if (totalMB >= 22000) return 'unlimited';
  if (totalMB >= 14000) return 'tier16';
  if (totalMB >= 7000) return 'tier8';
  return 'tier4';
}

export interface LocalModelInfo {
  /** Stable id used in UI state. */
  id: string;
  name: string;
  /** Parameter count label, e.g. '12B'. */
  params: string;
  /** Quantization label, e.g. 'Q4_K_M'. */
  quant: string;
  /** VRAM tier this model targets. */
  tier: VramTier;
  /** Filename saved into the models folder (also the served model id once loaded). */
  fileName: string;
  /** Direct Hugging Face resolve URL for the GGUF. */
  url: string;
  /** Approximate download size in bytes. */
  sizeBytes: number;
  /** One-line description of the model's character. */
  note: string;
  /** License summary (informational — redistribution matters for the paid release). */
  license: string;
  /** Release month as `YYYY-MM` (HF createdAt) — a currency signal; static, since creation is immutable. */
  released: string;
  /** All-time download count snapshot (HF), the fallback shown until live counts load. See DOWNLOADS_AS_OF. */
  downloads: number;
  /** True for native-reasoning models (default `<think>`) — surfaced as a badge so users pair them with
   *  the per-prompt reasoning-budget control. The engine handles both kinds identically; this is a UI hint. */
  reasoning?: boolean;
  /** The vision projector from the model's own repo, for an entry that can see images. The download saves
   *  it as `mmproj-<fileName>` beside the model, so the engine pairs the two. */
  projector?: ProjectorSource;
}

/** Where a vision projector downloads from, and its size in bytes. */
export interface ProjectorSource {
  url: string;
  sizeBytes: number;
}

const hf = (repo: string, file: string) => `https://huggingface.co/${repo}/resolve/main/${file}`;

/** The name a catalog projector is saved under, as electron/modelScan.cjs pairs it. */
export const projectorFileName = (modelFileName: string) => `mmproj-${modelFileName}`;

/** Bytes a catalog download fetches: the model plus its projector. */
export const downloadBytes = (m: LocalModelInfo) => m.sizeBytes + (m.projector?.sizeBytes ?? 0);

/** Month the `downloads` snapshots below were captured, for the "as of" label when live counts are offline. */
export const DOWNLOADS_AS_OF = '2026-07';

// Verified against the HF API (filenames, sizes, release dates, all-time downloads) July 2026. Entries here
// all happen to be roleplay finetunes — that's history, not an entry requirement (see the eligibility note at
// the top of this file). The one flagged `reasoning: true` is an RP finetune on a reasoning base
// (Qwen3.6-A3B); the local engine handles the thought segment (per-prompt budget → llama-server
// `thinking_budget_tokens`, with `<think>` restored when the template opens it). That handling is not a
// guarantee at small sizes, so screen any reasoning candidate for empty narrations before adding it.
// Refresh this list periodically; new models release often.
//
// ORDER IS LOAD-BEARING: entries are grouped by tier, and within a tier they run best-first by screen ranking
// (testing/baseline/leaderboard.md), with untested/unfit models last. The UI recommends a tier's FIRST entry
// and lists in this order (`groupModelsByFit` below, LocalModelModal) — keep new entries in rank position.
/* eslint-disable no-restricted-syntax -- catalog data: ids, file names, model and license names (proper names), sizes */
export const LOCAL_MODELS: LocalModelInfo[] = [
  // ≤4 GB — 2-4B
  // Thin by design, not by neglect: the 2026-07-17 screen (3 seeds each, gate world, built-in engine) cut
  // Qwen3-4B RPG Roleplay v2, Gemmasutra Small 4B, and Gemmasutra Mini 2B — all three missed the location
  // router's 90% gate (60/77/67%), and the Qwen3 one returned an empty narration on ~2 in 9 runs, which
  // stalls the turn loop outright. Impish is the only ≤4GB entry that cleared the gate, and only just (93%).
  // Backfilling this tier needs candidates that survive `npm run screen` — see testing/baseline/GATE-PROBE.md.
  {
    id: 'impish-llama-4b', name: 'Impish LLAMA 4B', params: '4B', quant: 'Q4_K_M', tier: 'tier4',
    fileName: 'Impish_LLAMA_V2-Q4_K_M.gguf',
    url: hf('SicariusSicariiStuff/Impish_LLAMA_4B_GGUF', 'Impish_LLAMA_V2-Q4_K_M.gguf'),
    sizeBytes: 2_780_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.impishLlama4b); }, license: 'Llama 3.2',
    released: '2025-07', downloads: 20_245,
  },

  // ≤8 GB — 8B / 12B
  {
    id: 'hauhau-gemma4-12b', name: 'Gemma-4 12B Uncensored (HauhauCS)', params: '12B', quant: 'Q4_K_M', tier: 'tier8',
    fileName: 'Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-Q4_K_M.gguf',
    url: hf('HauhauCS/Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced', 'Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-Q4_K_M.gguf'),
    // License 'gemma' (Gemma Terms of Use) as declared by the uploader — surfaced to the user, who is the party
    // bound by it on download. The app links to HF; it neither redistributes nor runs the weights itself.
    sizeBytes: 7_380_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.hauhauGemma412b); }, license: 'Gemma',
    released: '2026-06', downloads: 150_443,
    projector: {
      url: hf('HauhauCS/Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced', 'mmproj-Gemma4-12B-QAT-Uncensored-HauhauCS-Balanced-BF16.gguf'),
      sizeBytes: 175_115_264,
    },
  },
  {
    id: 'anubis-mini-8b', name: 'Anubis Mini 8B', params: '8B', quant: 'Q4_K_M', tier: 'tier8',
    fileName: 'Anubis-Mini-8B-v1h-Q4_K_M.gguf',
    url: hf('TheDrummer/Anubis-Mini-8B-v1-GGUF', 'Anubis-Mini-8B-v1h-Q4_K_M.gguf'),
    sizeBytes: 4_920_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.anubisMini8b); }, license: 'Llama 3.3',
    released: '2026-01', downloads: 12_035,
  },
  {
    id: 'stheno-8b-v34', name: 'Stheno v3.4 8B', params: '8B', quant: 'Q4_K_M', tier: 'tier8',
    fileName: 'Llama-3.1-8B-Stheno-v3.4-Q4_K_M.gguf',
    url: hf('bartowski/Llama-3.1-8B-Stheno-v3.4-GGUF', 'Llama-3.1-8B-Stheno-v3.4-Q4_K_M.gguf'),
    sizeBytes: 4_920_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.stheno8bV34); }, license: 'CC-BY-NC 4.0',
    released: '2024-09', downloads: 41_900,
  },
  {
    id: 'lunaris-8b-v1', name: 'Lunaris v1 8B', params: '8B', quant: 'Q4_K_M', tier: 'tier8',
    fileName: 'L3-8B-Lunaris-v1-Q4_K_M.gguf',
    url: hf('bartowski/L3-8B-Lunaris-v1-GGUF', 'L3-8B-Lunaris-v1-Q4_K_M.gguf'),
    sizeBytes: 4_920_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.lunaris8bV1); }, license: 'Llama 3',
    released: '2024-06', downloads: 153_645,
  },
  {
    id: 'wingless-imp-8b', name: 'Wingless Imp 8B', params: '8B', quant: 'Q4_K_M', tier: 'tier8',
    fileName: 'Wingless_Imp_8B.Q4_K_M.gguf',
    url: hf('mradermacher/Wingless_Imp_8B-GGUF', 'Wingless_Imp_8B.Q4_K_M.gguf'),
    sizeBytes: 4_920_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.winglessImp8b); }, license: 'Llama 3.1',
    released: '2025-02', downloads: 3_446,
  },

  // ≤16 GB — 12-24B
  {
    id: 'cydonia-24b-v43', name: 'Cydonia 24B v4.3', params: '24B', quant: 'Q4_K_M', tier: 'tier16',
    fileName: 'Cydonia-24B-v4zg-Q4_K_M.gguf',
    url: hf('TheDrummer/Cydonia-24B-v4.3-GGUF', 'Cydonia-24B-v4zg-Q4_K_M.gguf'),
    sizeBytes: 14_330_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.cydonia24bV43); }, license: 'Apache 2.0',
    released: '2025-11', downloads: 116_605,
  },
  {
    id: 'rocinante-x-12b', name: 'Rocinante-X 12B', params: '12B', quant: 'Q4_K_M', tier: 'tier16',
    fileName: 'Rocinante-X-12B-v1b-Q4_K_M.gguf',
    url: hf('TheDrummer/Rocinante-X-12B-v1-GGUF', 'Rocinante-X-12B-v1b-Q4_K_M.gguf'),
    sizeBytes: 7_480_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.rocinanteX12b); }, license: 'Apache 2.0',
    released: '2026-01', downloads: 44_913,
  },
  {
    id: 'paintedfantasy-24b', name: 'Painted Fantasy 24B v4.1', params: '24B', quant: 'Q4_K_M', tier: 'tier16',
    fileName: 'MS3.2-PaintedFantasy-v4.1-24B-Q4_K_M.gguf',
    url: hf('zerofata/MS3.2-PaintedFantasy-v4.1-24B-GGUF', 'MS3.2-PaintedFantasy-v4.1-24B-Q4_K_M.gguf'),
    sizeBytes: 14_330_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.paintedfantasy24b); }, license: 'Apache 2.0',
    released: '2026-02', downloads: 8_578,
  },
  {
    id: 'impish-bloodmoon-12b', name: 'Impish Bloodmoon 12B', params: '12B', quant: 'Q4_K_M', tier: 'tier16',
    fileName: 'Impish_Bloodmoon-Q4_K_M.gguf',
    url: hf('SicariusSicariiStuff/Impish_Bloodmoon_12B_GGUF', 'Impish_Bloodmoon-Q4_K_M.gguf'),
    sizeBytes: 7_480_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.impishBloodmoon12b); }, license: 'Apache 2.0',
    released: '2025-12', downloads: 32_488,
  },

  // No Limit — 26B MoE / 31B / 35B MoE / 70B
  {
    id: 'g4-meromero-31b', name: 'G4 MeroMero 31B', params: '31B', quant: 'Q4_K_M', tier: 'unlimited',
    fileName: 'G4-MeroMero-31B-Q4_K_M.gguf',
    url: hf('zerofata/G4-MeroMero-31B-gguf', 'G4-MeroMero-31B-Q4_K_M.gguf'),
    sizeBytes: 18_690_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.g4Meromero31b); }, license: 'Apache 2.0',
    released: '2026-05', downloads: 6_492,
  },
  {
    id: 'gemma4-styletune-26b-a4b', name: 'Gemma-4 26B StyleTune V2', params: '26B-A4B', quant: 'Q4_K_M', tier: 'unlimited',
    fileName: 'Gemma-4-26B-A4B-StyleTune-V2.i1-Q4_K_M.gguf',
    url: hf('mradermacher/Gemma-4-26B-A4B-StyleTune-V2-i1-GGUF', 'Gemma-4-26B-A4B-StyleTune-V2.i1-Q4_K_M.gguf'),
    sizeBytes: 17_210_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.gemma4Styletune26bA4b); }, license: 'Apache 2.0',
    released: '2026-06', downloads: 25_934,
  },
  {
    id: 'qwen36-35b-a3b-anko', name: 'Qwen3.6 35B-A3B Anko', params: '35B-A3B', quant: 'Q4_K_M', tier: 'unlimited',
    fileName: 'allura-org_Qwen3.6-35B-A3B-Anko-Q4_K_M.gguf',
    url: hf('bartowski/allura-org_Qwen3.6-35B-A3B-Anko-GGUF', 'allura-org_Qwen3.6-35B-A3B-Anko-Q4_K_M.gguf'),
    sizeBytes: 21_390_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.qwen3635bA3bAnko); }, license: 'Apache 2.0',
    released: '2026-04', downloads: 26_028, reasoning: true,
    projector: {
      url: hf('bartowski/allura-org_Qwen3.6-35B-A3B-Anko-GGUF', 'mmproj-allura-org_Qwen3.6-35B-A3B-Anko-f16.gguf'),
      sizeBytes: 899_283_296,
    },
  },
  {
    id: 'skyfall-31b', name: 'Skyfall 31B v4.2', params: '31B', quant: 'Q4_K_M', tier: 'unlimited',
    fileName: 'Skyfall-31B-v4y-Q4_K_M.gguf',
    url: hf('TheDrummer/Skyfall-31B-v4.2-GGUF', 'Skyfall-31B-v4y-Q4_K_M.gguf'),
    sizeBytes: 18_980_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.skyfall31b); }, license: 'Apache 2.0',
    released: '2026-02', downloads: 34_448,
  },
  {
    id: 'euryale-70b', name: 'Euryale 70B v2.3', params: '70B', quant: 'Q4_K_M', tier: 'unlimited',
    fileName: 'L3.3-70B-Euryale-v2.3-Q4_K_M.gguf',
    url: hf('bartowski/L3.3-70B-Euryale-v2.3-GGUF', 'L3.3-70B-Euryale-v2.3-Q4_K_M.gguf'),
    sizeBytes: 42_520_000_000, get note() { return i18n.t(($) => $.game.localModels.notes.euryale70b); }, license: 'Llama 3.3',
    released: '2024-12', downloads: 38_367,
  },
];
/* eslint-enable no-restricted-syntax */

/** The catalog model that a file name belongs to. */
export const catalogModel = (fileName: unknown): LocalModelInfo | undefined => LOCAL_MODELS.find((m) => m.fileName === fileName);

/** The catalog split by how each entry fits a detected GPU, as the setup gate's three sections. */
export interface ModelFitGroups {
  /** Models built for the detected tier, in catalog rank order. */
  bestFit: LocalModelInfo[];
  /** Models for smaller cards, nearest tier first. */
  alsoFits: LocalModelInfo[];
  /** Models that want more VRAM than was detected, nearest tier first. */
  tooBig: LocalModelInfo[];
  /** The pick: the best-fit group's first entry, or null if that tier is empty. */
  recommended: LocalModelInfo | null;
}

/**
 * Split the catalog into fit groups for a detected VRAM tier. Pure, so the gate's sections are testable
 * without rendering one. Catalog order is the only ranking signal and it survives inside every group, which
 * is why the recommendation is simply the best-fit group's first entry.
 */
export function groupModelsByFit(tier: VramTier): ModelFitGroups {
  const rank = (t: VramTier) => VRAM_TIERS.findIndex((v) => v.value === t);
  const detected = rank(tier);
  const bestFit = LOCAL_MODELS.filter((m) => m.tier === tier);
  // Array.sort is stable, so re-ordering by tier distance leaves catalog order intact inside each tier.
  const alsoFits = LOCAL_MODELS.filter((m) => rank(m.tier) < detected)
    .sort((a, b) => rank(b.tier) - rank(a.tier));
  const tooBig = LOCAL_MODELS.filter((m) => rank(m.tier) > detected)
    .sort((a, b) => rank(a.tier) - rank(b.tier));
  return { bestFit, alsoFits, tooBig, recommended: bestFit[0] ?? null };
}

/** The HF repo id for a model, parsed from its resolve URL — the key for live download-count lookups. */
export function repoOf(m: LocalModelInfo): string {
  return m.url.replace('https://huggingface.co/', '').split('/resolve/')[0];
}

/** `'2026-04'` → `'Apr 2026'`. Returns the input unchanged if it isn't a `YYYY-MM` string. */
export function formatReleased(ym: string): string {
  const [y, mo] = ym.split('-').map(Number);
  if (!y || !mo || mo < 1 || mo > 12) return ym;
  // eslint-disable-next-line i18next/no-literal-string -- time zone id, not text
  return formatDate(Date.UTC(y, mo - 1, 1), { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;

/** Compact download count: 1_244_993 → '1.2M', 41_900 → '41.9K', 900 → '900'. */
export function formatDownloads(n: number): string {
  // Pick the unit from the *rounded* value: 999_960 would otherwise land in the K branch and render
  // '1000.0K' instead of '1.0M'.
  if (n >= 999_950) return i18n.t(($) => $.game.localModels.millions, { value: formatNumber(n / 1_000_000, ONE_DECIMAL) });
  if (n >= 1_000) return i18n.t(($) => $.game.localModels.thousands, { value: formatNumber(n / 1_000, ONE_DECIMAL) });
  return formatNumber(n);
}

/** Human-readable size, GB-aware (the shared imageOptim.formatBytes tops out at MB). */
export function formatModelSize(bytes: number): string {
  // Every boundary picks its unit from the *rounded* value, as formatDownloads does: 999_960_000 would
  // otherwise render '1000 MB' instead of '1.0 GB', and 999_500 '1000 KB' instead of '1 MB'.
  if (bytes >= 999_500_000) return i18n.t(($) => $.game.localModels.gigabytes, { size: formatNumber(bytes / 1_000_000_000, ONE_DECIMAL) });
  if (bytes >= 999_500) return i18n.t(($) => $.game.localModels.megabytes, { size: Math.round(bytes / 1_000_000) });
  return i18n.t(($) => $.game.localModels.kilobytes, { size: Math.round(bytes / 1_000) });
}
