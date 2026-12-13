// Runs one model over the test actions, with the settings of src/lib/embeddingWorker.ts: WASM, one thread.
import { AutoModel, AutoTokenizer, env, pipeline } from '@huggingface/transformers';
import { rankOfRight } from './verdict.js';
import ortMjsUrl from 'onnxruntime-web-dist/ort-wasm-simd-threaded.jsep.mjs?url';
import ortWasmUrl from 'onnxruntime-web-dist/ort-wasm-simd-threaded.jsep.wasm?url';

const BATCH = 8;
// Keeps every WASM memory, so the page can report how far the runtime's heap grew.
const memories = new Set();
for (const key of ['instantiate', 'instantiateStreaming']) {
  const original = WebAssembly[key].bind(WebAssembly);
  WebAssembly[key] = async (...args) => {
    const result = await original(...args);
    const exports = (result.instance ?? result).exports ?? {};
    for (const value of Object.values(exports)) if (value instanceof WebAssembly.Memory) memories.add(value);
    return result;
  };
}
const NativeMemory = WebAssembly.Memory;
WebAssembly.Memory = new Proxy(NativeMemory, {
  construct(target, args) {
    const memory = new target(...args);
    memories.add(memory);
    return memory;
  },
});

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
env.useBrowserCache = false;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.wasmPaths = {
  mjs: new URL(ortMjsUrl, import.meta.url).href,
  wasm: new URL(ortWasmUrl, import.meta.url).href,
};

/** Copies each row out of the output tensor, scaled to length 1. */
const unitRows = (tensor) => {
  const [rows, dims] = tensor.dims;
  return Array.from({ length: rows }, (_, row) => {
    const vector = tensor.data.slice(row * dims, (row + 1) * dims);
    const length = Math.hypot(...vector);
    return vector.map((value) => value / length);
  });
};

async function loadMiniLm(id) {
  const extractor = await pipeline('feature-extraction', id, { dtype: 'q8', device: 'wasm' });
  return async (texts) => unitRows(await extractor(texts, { pooling: 'mean', normalize: true }));
}

/** LEAF's vector is its own `sentence_embedding` output, not the token mean that the pipeline gives. */
async function loadLeaf(id) {
  const tokenizer = await AutoTokenizer.from_pretrained(id);
  const model = await AutoModel.from_pretrained(id, { dtype: 'q8', device: 'wasm' });
  return async (texts) => {
    const output = await model(await tokenizer(texts, { padding: true, truncation: true }));
    return unitRows(output.sentence_embedding);
  };
}

const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);

/** The place of the best right memory for each action, counted from 1. */
const rankAll = (cases, actionVectors, memoryVectors) =>
  cases.map(({ story, right }, i) => rankOfRight(memoryVectors[story].map((vector) => dot(vector, actionVectors[i])), right));

async function run({ model, stories, cases }) {
  const progress = (step, done, total) => self.postMessage({ type: 'progress', step, done, total });
  const timed = async (work) => {
    const start = performance.now();
    const value = await work();
    return [value, performance.now() - start];
  };

  progress('Loading the model', 0, 1);
  const [embed, loadMs] = await timed(() => (model.leaf ? loadLeaf : loadMiniLm)(model.id));

  const actionVectors = [];
  const actionMs = [];
  for (const { action } of cases) {
    const [[vector], ms] = await timed(() => embed([model.queryPrefix + action]));
    actionVectors.push(vector);
    actionMs.push(ms);
    progress('Actions, one at a time', actionMs.length, cases.length);
  }

  const names = Object.keys(stories);
  const total = names.reduce((sum, name) => sum + stories[name].length, 0);
  const single = {};
  let done = 0;
  for (const name of names) {
    single[name] = [];
    for (const memory of stories[name]) {
      single[name].push((await embed([memory]))[0]);
      progress('Memories, one at a time', ++done, total);
    }
  }

  const grouped = {};
  const batchMs = [];
  done = 0;
  for (const name of names) {
    grouped[name] = [];
    for (let i = 0; i < stories[name].length; i += BATCH) {
      const texts = stories[name].slice(i, i + BATCH);
      const [vectors, ms] = await timed(() => embed(texts));
      grouped[name].push(...vectors);
      if (texts.length === BATCH) batchMs.push(ms);
      done += texts.length;
      progress('Memories, eight in one call', done, total);
    }
  }

  return {
    loadMs,
    firstActionMs: actionMs[0],
    actionMs,
    batchMs,
    ranks: rankAll(cases, actionVectors, single),
    batchRanks: rankAll(cases, actionVectors, grouped),
    heapMB: Math.round([...memories].reduce((sum, memory) => sum + memory.buffer.byteLength, 0) / 2 ** 20),
  };
}

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ type: 'result', result: await run(data) });
  } catch (error) {
    self.postMessage({ type: 'result', result: { error: String(error?.message ?? error) } });
  }
};
