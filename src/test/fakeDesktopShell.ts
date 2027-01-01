// A fake desktop shell for the AI setup tests: one download at a time, no file and no model load.
import { act } from '@testing-library/react';
import { DOWNLOAD_PAUSED } from '@/lib/imageGen/desktop';

type Status = 'stopped' | 'loading' | 'ready' | 'error';
interface Progress { fileName: string; received: number; total: number; done: boolean }

const GB = 1e9;

/** The shell: one download at a time, and Cancel ends it as a pause a moment later, as the real one does. */
export function fakeShell() {
  let state: { status: Status; modelId: string | null; error: string | null } = { status: 'stopped', modelId: null, error: null };
  const engine = new Set<(s: typeof state) => void>();
  const bytes = new Set<(p: Progress) => void>();
  const log: string[] = [];
  /** The load inside the download call. */
  let load: { resolve: () => void; reject: (e: Error) => void } | null = null;
  let current: { fileName: string; resolve: () => void; reject: (e: Error) => void } | null = null;
  const push = (status: Status, error: string | null = null) => {
    state = { status, modelId: status === 'ready' || status === 'loading' ? log.filter((l) => l.startsWith('download')).at(-1)?.slice(9) ?? null : null, error };
    engine.forEach((cb) => cb(state));
    if (status === 'ready') { load?.resolve(); load = null; }
    if (status === 'error') { load?.reject(new Error(error ?? 'Load failed.')); load = null; }
  };
  window.formamorphDesktop = {
    fetch: () => Promise.resolve({ ok: false, status: 0, body: '' }),
    llm: {
      status: async () => state,
      onStatus: (cb: (s: typeof state) => void) => { engine.add(cb); return () => { engine.delete(cb); }; },
      listModels: async () => [],
      listInstalled: async () => [],
      setOptions: async () => state,
      setContextOverflow: async () => 'truncate',
      stop: async () => {
        log.push('stop');
        // A stop before the launch finds nothing to stop, so the load goes on.
        if (state.status !== 'stopped') { push('stopped'); load?.reject(new Error('Stopped.')); load = null; }
        return state;
      },
      load: async () => state,
      download: ({ fileName }: { fileName: string }) => {
        if (current) return Promise.reject(new Error('Another model is downloading.'));
        log.push(`download ${fileName}`);
        return new Promise<{ path: string }>((resolve, reject) => {
          current = { fileName, resolve: () => resolve({ path: fileName }), reject };
        });
      },
      cancelDownload: async () => {
        log.push('cancel');
        setTimeout(() => { const ended = current; current = null; ended?.reject(new Error(DOWNLOAD_PAUSED)); }, 5);
        return true;
      },
      onDownloadProgress: (cb: (p: Progress) => void) => { bytes.add(cb); return () => { bytes.delete(cb); }; },
    },
    // Only the bridge members these components call.
  } as unknown as Window['formamorphDesktop'];
  const report = (received: number, done = false) => {
    const { fileName } = current!;
    bytes.forEach((cb) => cb({ fileName, received, total: 4 * GB, done }));
  };
  return {
    log,
    downloads: () => log.filter((l) => l.startsWith('download')).map((l) => l.slice(9)),
    progress: (received: number) => act(async () => report(received)),
    fail: (message: string) => act(async () => { const ended = current!; current = null; ended.reject(new Error(message)); }),
    /** The file is on disk and the engine starts to load it. */
    downloaded: ({ launched = true } = {}) => act(async () => {
      report(4 * GB, true);
      load = current;
      current = null;
      if (launched) push('loading');
    }),
    engine: (status: Status, error?: string) => act(async () => push(status, error)),
  };
}
