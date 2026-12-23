// The saved control is the only copy of the requests from before the World Editor gaps effort. These tests hold
// it to the cases, to the hash of each request, and to what goes out on the wire.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HELP_PICK_SYSTEM_PROMPT } from '@/lib/formaquestion/helpPrompt';
import { sseReply, sseResponse } from '@/test/aiTextFixtures';
import { WORLD_QUESTION_CONTROL_SHA } from '@/test/bundledRevisions';
import { CONTROL_PASSES, controlBodies, packControl, readControl, sendControl, withRules, type AnswerBody } from './world-question-control';
import { captureAnswerBody } from './world-question-open-ask';
import { OPEN_CASES } from './world-question-open-cases';

const saved = readControl();
const target = { endpoint: 'https://probe.test/v1/chat/completions', model: 'another-model', token: 'secret' };
const bodyOf = (question: string, sections = ['A', 'B']): AnswerBody => ({
  model: 'm', temperature: 0.2,
  messages: [{ role: 'system', content: 'Rules.' }, { role: 'user', content: `<world>\n${sections.map((text) => `<section kind="item">\n${text}\n</section>`).join('\n\n')}\n</world>\n\nQuestion: ${question}` }],
});

afterEach(() => vi.unstubAllGlobals());

describe('the saved control', () => {
  it('names the commit it came from', () => {
    expect(saved.commit).toMatch(/^[0-9a-f]{40}$/);
  });

  it('comes from the commit whose worlds the cases read', () => {
    expect(WORLD_QUESTION_CONTROL_SHA).toBe(saved.commit);
  });

  it('holds five requests for every case, and no case that is gone', () => {
    expect(Object.keys(saved.cases).sort()).toEqual(OPEN_CASES.map((c) => c.id).sort());
    for (const places of Object.values(saved.cases)) expect(places).toHaveLength(CONTROL_PASSES);
  });

  it.each(OPEN_CASES)('$id: asks the case\'s own question, in requests that match their hashes', (c) => {
    for (const body of controlBodies(saved, c.id)) {
      expect(body.messages.at(-1)!.content).toContain(`Question: ${c.question}\n`);
      expect(body.messages[0].content.startsWith(HELP_PICK_SYSTEM_PROMPT)).toBe(false);
    }
  });

  it('holds the world for a World Editor case, and no world for a library one', () => {
    for (const c of OPEN_CASES) {
      const worlds = controlBodies(saved, c.id).map((body) => body.messages.at(-1)!.content.includes('<world>'));
      if (c.editor !== 'worldEditor') expect(worlds, c.id).toEqual(worlds.map(() => false));
      else expect(worlds.some(Boolean), c.id).toBe(true);
    }
  });

  it('goes out as it was saved, but for the model, streaming and reasoning', async () => {
    const fetchSpy = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ choices: [{ message: { content: 'An answer.' } }] }));
    vi.stubGlobal('fetch', fetchSpy);
    const body = controlBodies(saved, 'open-charge')[0];
    expect(await sendControl(target, body)).toBe('An answer.');
    const sent = JSON.parse(String(fetchSpy.mock.calls[0][1].body)) as AnswerBody;
    expect(sent).toEqual({ ...body, model: 'another-model', stream: false, reasoning_effort: 'none' });
    expect(JSON.stringify(sent)).not.toContain('secret');
  });
});

describe('a packed control', () => {
  it('gives each request back exactly, and stores an equal request and a shared section once', () => {
    const passes = { one: [bodyOf('a'), bodyOf('a'), bodyOf('b')], two: [bodyOf('c', ['B', 'A'])] };
    const file = packControl(passes, 'c'.repeat(40), 'm');
    expect(controlBodies(file, 'one').map((body) => JSON.stringify(body))).toEqual(passes.one.map((body) => JSON.stringify(body)));
    expect(file.cases).toEqual({ one: [0, 0, 1], two: [2] });
    expect(file.texts.filter((text) => text.includes('\nA\n'))).toHaveLength(1);
  });

  it('refuses a request that someone edited', () => {
    const file = packControl({ one: [bodyOf('a')] }, 'c'.repeat(40), 'm');
    file.texts[0] = 'Other rules.';
    expect(() => controlBodies(file, 'one')).toThrow('not the one that was saved');
  });
});

describe('a request with other rules', () => {
  it('changes the rules text alone, also for rules with a replacement pattern in them', () => {
    const body = bodyOf('a');
    expect(withRules(body, 'Rules.', 'Pay $& or $1.')).toEqual({ ...body, messages: [{ role: 'system', content: 'Pay $& or $1.' }, body.messages[1]] });
  });
});

describe('a captured request', () => {
  const lantern = OPEN_CASES.find((c) => c.id === 'open-lantern')!;

  it('is the answer request the app builds for the open screen', async () => {
    const body = await captureAnswerBody(lantern, target, async () => sseResponse(sseReply('No section of the list answers the question.')));
    expect(body.messages.at(-1)!.content).toContain('World Editor dialog, Items tab, Profile tab');
    expect(body.messages.at(-1)!.content).toContain(`Question: ${lantern.question}`);
  });

  it('is refused when an AI Search request fails', async () => {
    await expect(captureAnswerBody(lantern, target, async () => new Response('busy', { status: 500 }))).rejects.toThrow('AI Search requests failed');
  });
});
