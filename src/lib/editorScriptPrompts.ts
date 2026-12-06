/**
 * The prompt host of one editor run, Test Code's or the Test Bench's (Q24). A confirm, an ask or an input waits
 * in the run's own store for the inline prompt line (Q49, Q53); a tell, a toast or a show lands in the run's notes (Q54).
 */

import { i18n } from '@/i18n/instance';
import {
  cancelOpenPrompts, createScriptPromptStore, noticeHost, PromptCanceled, type ScriptPromptHost, type ScriptPromptStore,
} from './scriptPrompts';

/** One editor run's prompts. */
export interface EditorPromptRun {
  host: ScriptPromptHost;
  /** The prompts waiting for an answer on the line. */
  store: ScriptPromptStore;
  /** Each tell, toast and show, in call order, as one line each. */
  notes: string[];
  /** Cancel every open prompt and every later one. */
  close(): void;
}

export function editorPromptRun(): EditorPromptRun {
  const store = createScriptPromptStore();
  // The run answers its own prompts, so the store never cancels for want of a listener.
  const unsubscribe = store.subscribe(() => {});
  const notes: string[] = [];
  let closed = false;
  const asks: ScriptPromptHost = {
    prompt: (request) => (closed ? Promise.reject(new PromptCanceled()) : store.prompt(request)),
  };
  const host = noticeHost(asks, {
    onTell: (text) => { notes.push(i18n.t(($) => $.game.editorScriptPrompts.tell, { text })); },
    onToast: (text) => { notes.push(i18n.t(($) => $.game.editorScriptPrompts.toast, { text })); },
    // Size and wrap are the script's own option words.
    onShow: ({ name, size, wrap }) => { notes.push(i18n.t(($) => $.game.editorScriptPrompts.show, { name, size, wrap })); },
  });
  return {
    host, store, notes,
    close() {
      closed = true;
      cancelOpenPrompts(store);
      unsubscribe();
    },
  };
}
