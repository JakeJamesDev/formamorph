// Adapted from kokoro-js (https://github.com/hexgrad/kokoro, Apache-2.0, copyright hexgrad and contributors):
// src/kokoro.js and src/voices.js. Holds the calls Text to Speech uses: load, generate, and dispose.
import { env, StyleTextToSpeech2Model, AutoTokenizer, Tensor, RawAudio } from "@huggingface/transformers";
import {
  DEFAULT_VOICE, KOKORO_MODEL_ID, KOKORO_MODEL_REVISION, KOKORO_VOICES, MODEL_CACHE_NAME, OFFICIAL_FILE_URLS, OFFICIAL_MODEL_ID,
} from "./kokoroModelFiles";
import { speechLibraryCache } from "./kokoroModelCache";
import { voiceBuffer } from "./kokoroVoiceFile";
import { phonemize, releasePhonemeStep, type Accent } from "./phonemeStep";

env.useCustomCache = true;
// Read at each call: a page outside a secure context has no `caches`.
env.customCache = speechLibraryCache({ open: (name) => caches.open(name) });

const STYLE_DIM = 256;
const SAMPLE_RATE = 24000;
const MAX_STYLE_TOKENS = 509;

export interface GenerateOptions {
  voice?: string;
  speed?: number;
  /** Ends the voice's request when it aborts. */
  signal?: AbortSignal;
}

export interface KokoroLoadOptions {
  dtype?: "fp32" | "fp16" | "q8" | "q4" | "q4f16";
  device?: "wasm" | "webgpu" | "cpu";
  revision?: string;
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

/** Frees the browser cache of the official model files that a build before the hosted model downloaded. */
async function dropOfficialModelFiles(): Promise<void> {
  if (typeof caches === "undefined") return;
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    await Promise.all(OFFICIAL_FILE_URLS.map((url) => cache.delete(url)));
  } catch (error) {
    console.warn("Unable to clear the official model files", error);
  }
}

/** Whether every official model file is in the browser cache, so loading it downloads nothing. */
async function isOfficialModelCached(): Promise<boolean> {
  // A missing or blocked cache throws here and reads as not cached.
  try {
    const cache = await caches.open(MODEL_CACHE_NAME);
    const hits = await Promise.all(OFFICIAL_FILE_URLS.map((url) => cache.match(url)));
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
  private readonly voices = new Map<string, Float32Array>();

  constructor(
    readonly model: KokoroModel,
    readonly tokenizer: Tokenizer,
    private readonly deps: KokoroClientDeps = {},
  ) {}

  /** Loads the model and its tokenizer. */
  static async from_pretrained(
    modelId: string,
    // eslint-disable-next-line no-restricted-syntax -- a model data type id
    { dtype = "fp32", device, revision }: KokoroLoadOptions = {},
  ): Promise<KokoroClient> {
    const [model, tokenizer] = await Promise.all([
      StyleTextToSpeech2Model.from_pretrained(modelId, { dtype, device, revision }),
      AutoTokenizer.from_pretrained(modelId, { revision }),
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
      return KokoroClient.loadOfficial(options).catch(() => { throw hostedError; });
    }
    await dropOfficialModelFiles();
    return client;
  }

  /** Loads the official model that an earlier build left in the browser cache. */
  static loadOfficial(options: Omit<KokoroLoadOptions, "revision"> = {}): Promise<KokoroClient> {
    return KokoroClient.from_pretrained(OFFICIAL_MODEL_ID, options);
  }

  async dispose(): Promise<void> {
    await Promise.all([this.model.dispose(), releasePhonemeStep()]);
  }

  /** Kept per client, so a voice whose file was deleted is saved again by the next model. */
  private async voiceData(voice: string, signal?: AbortSignal): Promise<Float32Array> {
    if (this.deps.loadVoice) return this.deps.loadVoice(voice);
    const hit = this.voices.get(voice);
    if (hit) return hit;
    const data = new Float32Array(await voiceBuffer(voice, undefined, signal));
    this.voices.set(voice, data);
    return data;
  }

  async generate(text: string, { voice = DEFAULT_VOICE, speed = 1, signal }: GenerateOptions = {}): Promise<RawAudio> {
    const accent = accentOf(voice);
    const phonemes = await (this.deps.phonemize ?? phonemize)(text, accent);
    const { input_ids } = this.tokenizer(phonemes, { truncation: true });
    return this.generateFromIds(input_ids, { voice, speed, signal });
  }

  private async generateFromIds(input_ids: Tensor, { voice = DEFAULT_VOICE, speed = 1, signal }: GenerateOptions = {}): Promise<RawAudio> {
    // The style row is picked by token count, minus the two boundary tokens.
    const tokenCount = Math.min(Math.max(input_ids.dims.at(-1)! - 2, 0), MAX_STYLE_TOKENS);
    const data = await this.voiceData(voice, signal);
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
