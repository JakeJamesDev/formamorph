import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hostedPromptEstimate, type CountedBody } from './hostedPromptCount';

/**
 * The window fit fixture FormamorphServer checks too: request bodies and the estimate the server makes for
 * each. It is a byte-for-byte copy of the server's file, pinned by the same hash; a change needs both repos.
 */
const bytes = readFileSync(new URL('../../test/fixtures/hostedWindowFit.json', import.meta.url));
const FIXTURE_SHA256 = '435b60f7433d83ddc9a1b6aa80cee5c874589eb6af9fab220c60d8628218ee18';
const fixture = JSON.parse(bytes.toString('utf8')) as { ratio: number; bodies: Array<{ name: string; body: CountedBody; estimate: number }> };

describe('the hosted prompt counter', () => {
  it('reads the shared fixture pinned by its content hash', () => {
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(FIXTURE_SHA256);
  });

  it.each(fixture.bodies.map((entry) => [entry.name, entry] as const))('estimates %s as the server does', (_name, entry) => {
    expect(hostedPromptEstimate(entry.body, fixture.ratio)).toBe(entry.estimate);
  });

  it('counts 4 characters per token when the state names no ratio', () => {
    // 40 characters of JSON: [{"role":"user","content":"abcdefghij"}]
    const body = { messages: [{ role: 'user', content: 'abcdefghij' }] };
    expect(JSON.stringify(body.messages)).toHaveLength(40);
    expect(hostedPromptEstimate(body, null)).toBe(10);
  });
});
