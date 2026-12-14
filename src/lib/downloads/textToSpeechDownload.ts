/** The Text to Speech row: the voice model, its voices, and the files of an earlier build. No setting uses them. */
import { i18n } from '@/i18n/instance';
import { KOKORO_MODEL_BYTES } from '@/lib/tts/kokoroModelFiles';
import type { VoiceModel } from '@/lib/tts/voiceModel';
import type { DownloadAdapter, DownloadPhase } from './downloads';

export function textToSpeechDownload(voice: VoiceModel): DownloadAdapter {
  // The answer is in before a list opens, so its row doesn't grow to the reason under the pointer.
  void voice.checkSupport();
  return {
    id: 'textToSpeech',
    read() {
      const { download, progress, error, complete, storedBytes, earlierFiles, supported } = voice.getState();
      const unsupported = supported === false ? i18n.t(($) => $.game.tts.noWebGpu) : null;
      const phase: DownloadPhase = download === 'running' ? 'downloading' : download === 'failed' ? 'failed' : complete ? 'ready' : 'absent';
      const here = phase === 'ready' || (unsupported !== null && storedBytes > 0);
      return {
        phase,
        progress,
        error,
        updates: earlierFiles,
        size: here ? { bytes: storedBytes, where: 'device' } : { bytes: KOKORO_MODEL_BYTES, where: 'download' },
        storedBytes,
        unsupported,
      };
    },
    subscribe: (listener) => { voice.subscribe(listener); },
    refresh: () => voice.refresh(),
    uses: () => [],
    start: () => voice.download(),
    stop: () => voice.cancel(),
    remove: () => voice.deleteFiles(),
  };
}
