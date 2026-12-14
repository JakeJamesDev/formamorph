/** The app's one voice model, wired to the browser, and the hook that reads it. */
import { useSyncExternalStore } from 'react';
import { hasWebGpu } from '@/lib/webGpu';
import { createVoiceModel, type VoiceModel, type VoiceModelState } from './voiceModel';

let instance: VoiceModel | null = null;

export function voiceModel(): VoiceModel {
  instance ??= createVoiceModel({
    fetch: (url, init) => fetch(url, init),
    // Read at each call: a page outside a secure context has no `caches`, and the download then fails with an error.
    caches: { open: (name) => caches.open(name) },
    hasWebGpu,
  });
  return instance;
}

/** The voice model's live state. */
export function useVoiceModelState(): VoiceModelState {
  const voice = voiceModel();
  return useSyncExternalStore(voice.subscribe, voice.getState);
}
