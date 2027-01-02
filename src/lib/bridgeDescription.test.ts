import { describe, it, expect, vi, afterEach } from 'vitest';
import { bridgeDescription } from './bridgeDescription';
import { sentBody, sseReply, stubStream, textSnapshot } from '@/test/aiTextFixtures';

const PROMPT = 'Rewrite <SUBJECT>. Cover <SUBJECT DETAILS>.';
const opts = { prompt: PROMPT, snapshot: textSnapshot() };

afterEach(() => vi.unstubAllGlobals());

describe('bridgeDescription', () => {
  it('returns the trimmed answer on success', async () => {
    stubStream(sseReply('  Rewritten.  '));
    await expect(bridgeDescription('note', 'playerDescription', 'character', opts)).resolves.toBe('Rewritten.');
  });

  it('sends the prompt with its chips filled in for the subject, the source text, its cap and its sampler pin', async () => {
    const spy = stubStream(sseReply('ok'));
    await bridgeDescription('blurb', 'aiDescription', 'location', opts);
    const body = sentBody(spy);
    expect(body.model).toBe('m');
    expect(body.temperature).toBe(0.6);
    expect(body.max_tokens).toBe(400);
    expect(body.messages).toEqual([
      { role: 'system', content: 'Rewrite this place. Cover layout, atmosphere, and what stands out on arrival.' },
      { role: 'user', content: 'blurb' },
    ]);
  });

  it('throws on a non-OK response', async () => {
    stubStream(() => new Response('nope', { status: 500 }));
    await expect(bridgeDescription('x', 'playerDescription', 'character', opts)).rejects.toThrow('HTTP 500');
  });

  it('throws on an empty answer', async () => {
    stubStream(sseReply('   '));
    await expect(bridgeDescription('x', 'playerDescription', 'character', opts)).rejects.toThrow('empty answer');
  });
});
