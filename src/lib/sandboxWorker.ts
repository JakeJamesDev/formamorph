// The sandbox Worker: Script runs evaluate here, off the main thread.

import { createSandboxRunner, type SandboxInMessage } from './sandboxRunner';

const runner = createSandboxRunner((message) => self.postMessage(message));
self.addEventListener('message', (event: MessageEvent<SandboxInMessage>) => runner.receive(event.data));
