import { InProcessSandboxWorker, setSandboxWorker } from '@/lib/scriptSandbox';
import type { SandboxInMessage } from '@/lib/sandboxRunner';

/** Sandbox runs go to an in-process Worker that crashes when run `n` (from 1) arrives; later runs get a fresh one. */
export function crashSandboxOnRun(n: number) {
  let runs = 0;
  let workers = 0;
  const restore = setSandboxWorker(() => {
    workers += 1;
    const worker = new InProcessSandboxWorker();
    const deliver = worker.postMessage.bind(worker);
    worker.postMessage = (message: SandboxInMessage) => {
      if (message.kind === 'run') runs += 1;
      if (message.kind === 'run' && runs === n) queueMicrotask(() => worker.fail('The sandbox crashed'));
      else deliver(message);
    };
    // The in-process worker has the Worker members the client calls, not the whole interface.
    return worker as unknown as Worker;
  });
  return { restore, runs: () => runs, workers: () => workers };
}
