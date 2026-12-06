// Adapted from kokoro-js (https://github.com/hexgrad/kokoro, Apache-2.0, copyright hexgrad and contributors):
// src/kokoro.js and src/voices.js. Holds the calls Text to Speech uses: load, generate, and dispose.
import { i18n } from '@/i18n/instance';
import { StyleTextToSpeech2Model, AutoTokenizer, Tensor, RawAudio, type ProgressInfo } from "@huggingface/transformers";
import modelPin from "./kokoroModelPin.json";
import { phonemize, releasePhonemeStep, type Accent } from "./phonemeStep";

const STYLE_DIM = 256;
const SAMPLE_RATE = 24000;
const MAX_STYLE_TOKENS = 509;
const OFFICIAL_MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";
const VOICE_BASE_URL = `https://huggingface.co/${OFFICIAL_MODEL_ID}/resolve/main/voices`;
const VOICE_CACHE_NAME = "kokoro-voices";

/** The official fp32 export with one vocoder layer rewritten, which some graphics drivers compute wrong (scripts/patchKokoroModel.mjs). */
export const KOKORO_MODEL_ID = modelPin.repo;
/** The exact upload, so the file a build loads cannot change after release. */
export const KOKORO_MODEL_REVISION = modelPin.revision;

// The library's browser cache, and the keys it stores the official export's model files under.
const MODEL_CACHE_NAME = "transformers-cache";
const OFFICIAL_MODEL_FILES = ["config.json", "tokenizer.json", "tokenizer_config.json", "onnx/model.onnx"]
  .map((file) => `https://huggingface.co/${OFFICIAL_MODEL_ID}/resolve/main/${file}`);

/** Voice ids in picker order; the first letter is the accent (`a` American, `b` British). */
export const KOKORO_VOICES = [
  "af_heart", "af_alloy", "af_aoede", "af_bella", "af_jessica",
  "af_kore", "af_nicole", "af_nova", "af_river", "af_sarah",
  "af_sky", "am_adam", "am_echo", "am_eric", "am_fenrir",
  "am_liam", "am_michael", "am_onyx", "am_puck", "am_santa",
  "bf_emma", "bf_isabella", "bm_george", "bm_lewis", "bf_alice",
  "bf_lily", "bm_daniel", "bm_fable",
] as const;

export interface GenerateOptions {
  voice?: string;
  speed?: number;
}

/** Bytes of the model files read so far; `total` grows as each file announces its size. */
export interface KokoroLoadProgress {
  loaded: number;
  total: number;
}

export interface KokoroLoadOptions {
  dtype?: "fp32" | "fp16" | "q8" | "q4" | "q4f16";
  device?: "wasm" | "webgpu" | "cpu";
  revision?: string;
  onProgress?: (progress: KokoroLoadProgress) => void;
}

// The share of the total a load advances between two progress reports.
const PROGRESS_STEP = 0.005;

/** The library's per-file progress events, summed across the files of one load. */
function progressSum(onProgress: (progress: KokoroLoadProgress) => void) {
  const files = new Map<string, KokoroLoadProgress>();
  let reported: KokoroLoadProgress = { loaded: 0, total: 0 };
  return (info: ProgressInfo) => {
    if (info.status !== "progress") return;
    files.set(info.file, { loaded: info.loaded, total: info.total });
    let loaded = 0;
    let total = 0;
    for (const file of files.values()) {
      loaded += file.loaded;
      total += file.total;
    }
    // The library reports every network chunk, thousands per file; a listener that redraws needs far fewer.
    const step = total * PROGRESS_STEP;
    if (loaded < total && loaded - reported.loaded < step) return;
    reported = { loaded, total };
    onProgress(reported);
  };
}

/** The model call the client needs; `StyleTextToSpeech2Model` satisfies it. */
export interface KokoroModel {
  (inputs: Record<string, Tensor>): Promise<{ waveform: { data: Float32Array } }>;
  dispose(): Promise<unknown>;
}

export type Tokenizer = (text: string, options: { truncation: boolean }) => { input_ids: Tensor };

export interface KokoroClientDeps {
  phonemize?: (text: string, accent: Accent) => Promise<string>;
  loadVoice?: (voice: string) => Promise<Float32Array>;
}

const voiceCache = new Map<string, Float32Array>();

async function fetchVoiceBuffer(id: string): Promise<ArrayBuffer> {
  const url = `${VOICE_BASE_URL}/${id}.bin`;
  let cache: Cache | undefined;
  try {
    cache = await caches.open(VOICE_CACHE_NAME);
    const hit = await cache.match(url);
    if (hit) return await hit.arrayBuffer();
  } catch (error) {
    console.warn("Unable to open cache", error);
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(i18n.t(($) => $.game.tts.voiceFailed, { voice: id, status: response.status }));
  const buffer = await response.arrayBuffer();
  if (cache) {
    try {
      await cache.put(url, new Response(buffer, { headers: response.headers }));
    } catch (error) {
      console.warn("Unable to cache file", error);
    }
  }
  return buffer;
}

async function loadVoiceData(voice: string): Promise<Float32Array> {
  const hit = voiceCache.get(voice);
  if (hit) return hit;
  const data = new Float32Array(await fetchVoiceBuffer(voice));
  voiceCache.set(voice, data);
  return data;
}

/** Frees the browser cache of the official model files a build before the hosted model downloaded. */
async function dropOfficialModelFiles(): Promise<void> {
  if (typeof caches === "undefined") return;
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    await Promise.all(OFFICIAL_MODEL_FILES.map((url) => cache.delete(url)));
  } catch (error) {
    console.warn("Unable to clear the official model files", error);
  }
}

/** Whether every official model file is in the browser cache, so loading it downloads nothing. */
async function isOfficialModelCached(): Promise<boolean> {
  // A missing or blocked cache throws here and reads as not cached.
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const hits = await Promise.all(OFFICIAL_MODEL_FILES.map((url) => cache.match(url)));
    return hits.every((hit) => hit !== undefined);
  } catch {
    return false;
  }
}

function accentOf(voice: string): Accent {
  if (!(KOKORO_VOICES as readonly string[]).includes(voice)) {
    throw new Error(`Voice "${voice}" not found. Should be one of: ${KOKORO_VOICES.join(", ")}.`);
  }
  return voice.startsWith("b") ? "b" : "a";
}

export class KokoroClient {
  constructor(
    readonly model: KokoroModel,
    readonly tokenizer: Tokenizer,
    private readonly deps: KokoroClientDeps = {},
  ) {}

  /** Loads the model and its tokenizer. */
  static async from_pretrained(
    modelId: string,
    // eslint-disable-next-line no-restricted-syntax -- a model data type id
    { dtype = "fp32", device, revision, onProgress }: KokoroLoadOptions = {},
  ): Promise<KokoroClient> {
    const progress_callback = onProgress && progressSum(onProgress);
    const [model, tokenizer] = await Promise.all([
      StyleTextToSpeech2Model.from_pretrained(modelId, { dtype, device, revision, progress_callback }),
      AutoTokenizer.from_pretrained(modelId, { revision, progress_callback }),
    ]);
    // The library's types are wider than the calls this client makes.
    return new KokoroClient(model as unknown as KokoroModel, tokenizer as unknown as Tokenizer);
  }

  /**
   * Loads the hosted model at its pinned revision. When that fails and an earlier build left the official
   * model in the browser cache, loads that one, so a player who is offline keeps Text to Speech.
   */
  static async load(options: Omit<KokoroLoadOptions, "revision"> = {}): Promise<KokoroClient> {
    let client: KokoroClient;
    try {
      client = await KokoroClient.from_pretrained(KOKORO_MODEL_ID, { ...options, revision: KOKORO_MODEL_REVISION });
    } catch (hostedError) {
      if (!(await isOfficialModelCached())) throw hostedError;
      console.warn("The hosted voice model did not load; using the cached official one", hostedError);
      // The first failure is the one worth reporting when the cached model fails the same way.
      return KokoroClient.from_pretrained(OFFICIAL_MODEL_ID, options).catch(() => { throw hostedError; });
    }
    await dropOfficialModelFiles();
    return client;
  }

  async dispose(): Promise<void> {
    await Promise.all([this.model.dispose(), releasePhonemeStep()]);
  }

  async generate(text: string, { voice = "af_heart", speed = 1 }: GenerateOptions = {}): Promise<RawAudio> {
    const accent = accentOf(voice);
    const phonemes = await (this.deps.phonemize ?? phonemize)(text, accent);
    const { input_ids } = this.tokenizer(phonemes, { truncation: true });
    return this.generateFromIds(input_ids, { voice, speed });
  }

  private async generateFromIds(input_ids: Tensor, { voice = "af_heart", speed = 1 }: GenerateOptions = {}): Promise<RawAudio> {
    // The style row is picked by token count, minus the two boundary tokens.
    const tokenCount = Math.min(Math.max(input_ids.dims.at(-1)! - 2, 0), MAX_STYLE_TOKENS);
    const data = await (this.deps.loadVoice ?? loadVoiceData)(voice);
    const offset = tokenCount * STYLE_DIM;
    const style = new Tensor("float32", data.slice(offset, offset + STYLE_DIM), [1, STYLE_DIM]);
    const { waveform } = await this.model({
      input_ids,
      style,
      speed: new Tensor("float32", [speed], [1]),
    });
    return new RawAudio(waveform.data, SAMPLE_RATE);
  }
}
