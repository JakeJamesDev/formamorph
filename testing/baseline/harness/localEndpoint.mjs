// The local probe target: the LAN GPU server's llama-server router. PROBE_LOCAL_BASE points it elsewhere.
export const LOCAL_BASE = (process.env.PROBE_LOCAL_BASE ?? 'http://192.168.1.102:8080').replace(/\/+$/, '');
export const LOCAL_CHAT_ENDPOINT = `${LOCAL_BASE}/v1/chat/completions`;

const TIMEOUT_MS = 10_000;

async function getJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${url} answered HTTP ${response.status}`);
  return response.json();
}

/** The loaded models, read from a llama-server router (`/models`) or LM Studio (`/api/v0/models`). */
async function loadedModels(endpoint) {
  const origin = new URL(endpoint).origin;
  const router = await getJson(`${origin}/models`).catch(() => null);
  if (router?.data?.some((model) => model.status)) {
    return router.data.filter((model) => model.status?.value === 'loaded').map((model) => ({
      id: model.id,
      // The preset and GGUF facts stay fixed across reloads; the args carry a fresh port each time.
      metadata: { id: model.id, preset: model.status.preset, meta: model.meta },
    }));
  }
  const studio = await getJson(`${origin}/api/v0/models`);
  return studio.data.filter((model) => model.state === 'loaded' && model.type === 'llm').map((model) => ({ id: model.id, metadata: model }));
}

/** The one loaded LLM's id; throws unless exactly one is loaded. */
export async function loadedModelId(endpoint) {
  const loaded = await loadedModels(endpoint);
  if (loaded.length !== 1) throw new Error(`Expected one loaded LLM at ${new URL(endpoint).origin}, found ${loaded.length}; pass --model.`);
  return loaded[0].id;
}

/** The facts that identify a loaded model's build and settings, for comparing runs; undefined when it is not loaded. */
export async function loadedModelMetadata(endpoint, model) {
  return (await loadedModels(endpoint)).find((loaded) => loaded.id === model)?.metadata;
}

/** The model's slot count and total context on a llama-server router; null elsewhere or when it is not loaded. */
export async function routerLoad(endpoint, model) {
  const props = await getJson(`${new URL(endpoint).origin}/props?model=${encodeURIComponent(model)}`).catch(() => null);
  const slots = props?.total_slots;
  const perSlot = props?.default_generation_settings?.n_ctx;
  return slots && perSlot ? { parallel: slots, contextLength: slots * perSlot } : null;
}
