/**
 * Where the voice model's files and voices live: our pinned copy and the official one on Hugging Face, and the
 * browser caches that hold them. It loads no speech code, so the Downloads list can read it.
 */
import { MODEL_CACHE_NAME } from '@/lib/embeddingModelFiles';
import modelPin from './kokoroModelPin.json';

export { MODEL_CACHE_NAME };

/** The official fp32 export with one vocoder layer rewritten, which some graphics drivers compute wrong (scripts/patchKokoroModel.mjs). */
export const KOKORO_MODEL_ID = modelPin.repo;
/** The exact upload, so the file a build loads cannot change after release. */
export const KOKORO_MODEL_REVISION = modelPin.revision;
// eslint-disable-next-line no-restricted-syntax -- a model id, not text
export const OFFICIAL_MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';

const HUB = 'https://huggingface.co';

/** The files an fp32 load opens, small ones first. `npm run check:embedding-model` compares them with the upload. */
export const KOKORO_MODEL_FILES: readonly { path: string; size: number }[] = modelPin.files;

/** The bytes of every file a load opens. */
export const KOKORO_MODEL_BYTES = KOKORO_MODEL_FILES.reduce((sum, { size }) => sum + size, 0);

/** One file's address, which is also the key the speech library reads it from in the browser cache. */
export const kokoroFileUrl = (path: string): string => `${HUB}/${KOKORO_MODEL_ID}/resolve/${KOKORO_MODEL_REVISION}/${path}`;

/** The official model's files, which builds before the hosted copy cached. */
export const OFFICIAL_FILE_URLS: readonly string[] = KOKORO_MODEL_FILES.map(({ path }) => `${HUB}/${OFFICIAL_MODEL_ID}/resolve/main/${path}`);

/** Whether a key of the shared model cache belongs to the voice model, at any revision. */
export const isVoiceModelUrl = (url: string): boolean => [KOKORO_MODEL_ID, OFFICIAL_MODEL_ID].some((id) => url.startsWith(`${HUB}/${id}/`));

/** The browser cache of the voices. It holds nothing else. */
export const VOICE_CACHE_NAME = 'kokoro-voices';

/** Voice ids in picker order; the first letter is the accent (`a` American, `b` British). */
export const KOKORO_VOICES = [
  'af_heart', 'af_alloy', 'af_aoede', 'af_bella', 'af_jessica',
  'af_kore', 'af_nicole', 'af_nova', 'af_river', 'af_sarah',
  'af_sky', 'am_adam', 'am_echo', 'am_eric', 'am_fenrir',
  'am_liam', 'am_michael', 'am_onyx', 'am_puck', 'am_santa',
  'bf_emma', 'bf_isabella', 'bm_george', 'bm_lewis', 'bf_alice',
  'bf_lily', 'bm_daniel', 'bm_fable',
] as const;

/** The voice a reading uses until the player picks one. */
export const DEFAULT_VOICE = KOKORO_VOICES[0];

/** One voice's address, which is also its key in the voice cache. */
export const voiceUrl = (id: string): string => `${HUB}/${OFFICIAL_MODEL_ID}/resolve/main/voices/${id}.bin`;
