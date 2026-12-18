import { describe, expect, it } from 'vitest';
import { answerFor, setAutoAnswer, answeredPrompts } from './devScriptPrompts';
import { scriptPrompts } from './scriptPrompts';

describe('the dev prompt answers', () => {
  it('answers each kind with a value the store accepts', async () => {
    setAutoAnswer(true);
    try {
      const picked = await scriptPrompts.prompt({ kind: 'ask', question: 'Which?', options: ['a', 'b'], multiple: false });
      const many = await scriptPrompts.prompt({ kind: 'ask', question: 'Which?', options: ['a', 'b'], multiple: true });
      const yes = await scriptPrompts.prompt({ kind: 'confirm', question: 'Go?' });
      const typed = await scriptPrompts.prompt({ kind: 'input', question: 'Word?' });
      expect([picked, many, yes, typed]).toEqual([0, [0], true, 'x']);
      expect(answeredPrompts()).toBe(4);
      expect(scriptPrompts.pending()).toEqual([]);
    } finally {
      setAutoAnswer(false);
    }
  });

  it('keeps the count after it is turned off and on again', async () => {
    const before = answeredPrompts();
    setAutoAnswer(true);
    await scriptPrompts.prompt({ kind: 'confirm', question: 'Go?' });
    setAutoAnswer(true);
    await scriptPrompts.prompt({ kind: 'confirm', question: 'Go?' });
    setAutoAnswer(false);
    expect(answeredPrompts() - before).toBe(2);
  });

  it('answers a notice with nothing', () => {
    expect(answerFor({ id: 'x', request: { kind: 'tell', text: 'hi' } })).toBeUndefined();
  });
});
