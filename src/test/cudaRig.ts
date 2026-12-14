/**
 * A fake desktop bridge for the CUDA engine build. It keeps files the way `electron/cudaInstall.cjs` does: a
 * canceled download leaves its partial files, and the next one continues from them. The test moves the transfer.
 */
import type { CudaInstallError, CudaStatus, CudaSupport, LocalLlmState } from '@/lib/imageGen/desktop';

/** Bytes of the fake build: 597 MB to download, 779 MB unpacked. */
export const cudaBytes = { download: 597_095_257, unpacked: 779_369_069 };

export const DRIVER_TOO_OLD: CudaSupport = { supported: false, reason: 'driver-too-old', driverFloor: 580, cardName: 'NVIDIA GeForce RTX 3060' };

/** What the desktop app reports when it finds no NVIDIA card. */
export const NO_CARD = { nvidia: false, support: { supported: false, reason: 'no-nvidia-card' } } satisfies Pick<CudaStatus, 'nvidia' | 'support'>;

type Machine = { nvidia: boolean; support: CudaSupport; installed: boolean; olderBytes: number; partialBytes: number; error: CudaInstallError | null };

const engineState = (status: LocalLlmState['status']) => ({ status }) as LocalLlmState;

export function cudaRig(over: Partial<Machine> = {}, engineStatus: LocalLlmState['status'] = 'stopped') {
  const machine: Machine = { nvidia: true, support: { supported: true }, installed: false, olderBytes: 0, partialBytes: 0, error: null, ...over };
  let job: { received: number; phase: 'download' | 'verify' | 'unpack'; from: number } | null = null;
  let engine = engineState(engineStatus);
  const listeners = new Set<(s: CudaStatus) => void>();
  const engineListeners = new Set<(s: LocalLlmState) => void>();
  const calls: string[] = [];

  const status = (): CudaStatus => {
    const { nvidia, support, installed, olderBytes, partialBytes, error } = machine;
    const base = {
      nvidia, support, downloadBytes: cudaBytes.download,
      storedBytes: olderBytes + (installed ? cudaBytes.unpacked : 0) + (job?.received ?? partialBytes),
    };
    if (job) return { ...base, state: 'downloading', received: job.received, total: cudaBytes.download, phase: job.phase, ...(olderBytes ? { replacing: true as const } : {}) };
    if (installed) return { ...base, state: 'installed', tag: 'b9' };
    if (!support.supported) return { ...base, state: 'unsupported' };
    return { ...base, state: olderBytes ? 'stale' : 'not-installed', partialBytes, ...(error ? { error } : {}) };
  };
  const push = () => {
    const now = status();
    listeners.forEach((listener) => listener(now));
  };

  return {
    calls,
    machine,
    push,
    /** Bytes the running download started with. */
    startedFrom: () => job?.from ?? null,
    receive(received: number) { job!.received = received; push(); },
    step(phase: 'verify' | 'unpack') { Object.assign(job!, { phase, received: cudaBytes.download }); push(); },
    finish() { job = null; Object.assign(machine, { installed: true, partialBytes: 0 }); push(); },
    fail(error: CudaInstallError) { machine.partialBytes = job?.received ?? machine.partialBytes; job = null; machine.error = error; push(); },
    setEngine(next: LocalLlmState['status']) {
      engine = engineState(next);
      engineListeners.forEach((listener) => listener(engine));
    },
    desktop: {
      cuda: {
        status: async () => status(),
        async install() {
          calls.push('install');
          machine.error = null;
          job = { received: machine.partialBytes, from: machine.partialBytes, phase: 'download' };
          push();
          return status();
        },
        async cancel() {
          calls.push('cancel');
          if (job) machine.partialBytes = job.received;
          job = null;
          push();
          return true;
        },
        async remove() {
          calls.push('remove');
          job = null;
          Object.assign(machine, { installed: false, olderBytes: 0, partialBytes: 0, error: null });
          push();
          return status();
        },
        retry: async () => status(),
        onStatus(listener: (s: CudaStatus) => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
      },
      llm: {
        status: async () => engine,
        onStatus(listener: (s: LocalLlmState) => void) { engineListeners.add(listener); return () => { engineListeners.delete(listener); }; },
      },
    },
  };
}
