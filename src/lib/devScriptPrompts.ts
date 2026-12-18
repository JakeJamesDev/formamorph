// DEV only: answers the Script prompt store's prompts, so a measured run never waits on a person.

import { scriptPrompts, type PendingPrompt, type ScriptPromptAnswer, type ScriptPromptStore } from './scriptPrompts';

/** The answer a player who takes the first choice gives. */
export function answerFor({ request }: PendingPrompt): ScriptPromptAnswer {
  switch (request.kind) {
    case 'confirm': return true;
    case 'ask': return request.multiple ? [0] : 0;
    case 'input': return 'x';
    default: return undefined;
  }
}

interface Answering {
  stop: () => void;
  answered: () => number;
}

let answering: Answering | null = null;
let answeredTotal = 0;

/** Answers every prompt `store` holds now and every one that opens later; `stop` ends it. */
function autoAnswerPrompts(store: ScriptPromptStore): Answering {
  let stopped = false;
  let count = 0;
  const answerOpen = () => {
    for (const prompt of store.pending()) {
      store.answer(prompt.id, answerFor(prompt));
      count += 1;
    }
  };
  // The store notifies while it closes a prompt; answer after it settles.
  const unsubscribe = store.subscribe(() => queueMicrotask(() => { if (!stopped) answerOpen(); }));
  answerOpen();
  return {
    stop: () => {
      stopped = true;
      answeredTotal += count;
      unsubscribe();
    },
    answered: () => count,
  };
}

/** Turns the answering on or off for the game's prompt store. The count outlives a fixture load that registers it again. */
export function setAutoAnswer(on: boolean): void {
  answering?.stop();
  answering = on ? autoAnswerPrompts(scriptPrompts) : null;
}

/** Prompts answered since the page loaded. */
export const answeredPrompts = (): number => answeredTotal + (answering?.answered() ?? 0);
