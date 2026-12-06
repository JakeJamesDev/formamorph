/**
 * Web Worker for the Bench's background pass. It holds a mirror of the edited world, fed by patches of the
 * records each edit replaced, so neither the pass nor the world's transfer blocks the editor.
 */
import { pinUiLanguage } from '@/i18n/workerStart';
import { pinFormatLocale } from '@/i18n/formatLocale';
import { createBenchReplier } from './benchPass';
import { createWorldMirror } from './worldMirror';

const mirror = createWorldMirror();
const reply = createBenchReplier();
// One message at a time, in arrival order: a language load must not let a later patch run first.
let queue: Promise<void> = Promise.resolve();

self.addEventListener('message', (event) => {
  const { id, patch, formatLocale, uiLanguage } = event.data;
  queue = queue.then(async () => {
    try {
      pinFormatLocale(formatLocale);
      await pinUiLanguage(uiLanguage);
      self.postMessage({ type: 'success', id, result: reply(mirror.apply(patch)) });
    } catch (error: unknown) {
      const { message, stack } = error instanceof Error ? error : new Error(String(error));
      self.postMessage({ type: 'error', id, error: { message, stack } });
    }
  });
});
