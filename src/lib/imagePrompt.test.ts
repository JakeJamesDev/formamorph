import { describe, it, expect, vi } from 'vitest';
import { normalizeBooruTags, buildImagePrompt, SUBJECT_GUIDANCE, DEFAULT_TAG_PROMPT } from './imagePrompt';
import { sentBody, sseReply, sseResponse, stubStream, textSnapshot } from '@/test/aiTextFixtures';

describe('normalizeBooruTags', () => {
  it('splits CamelCase/PascalCase joined tokens into spaced words', () => {
    expect(normalizeBooruTags('ModernSuburbanHome, BackyardPool')).toBe('modern suburban home, backyard pool');
  });

  it('handles acronym boundaries (HTMLParser → html parser)', () => {
    expect(normalizeBooruTags('HTMLParser')).toBe('html parser');
  });

  it('turns underscores into spaces', () => {
    expect(normalizeBooruTags('silver_hair, white_picket_fence')).toBe('silver hair, white picket fence');
  });

  it('lowercases and strips stray punctuation', () => {
    expect(normalizeBooruTags('Silver Hair!, (Outdoors).')).toBe('silver hair, outdoors');
  });

  it('splits on newlines as well as commas', () => {
    expect(normalizeBooruTags('1girl\nsilver hair\noutdoors')).toBe('1girl, silver hair, outdoors');
  });

  it('dedupes case-insensitively and drops empty segments', () => {
    expect(normalizeBooruTags('Outdoors, outdoors, , day,')).toBe('outdoors, day');
  });

  it('preserves count tags like 1girl', () => {
    expect(normalizeBooruTags('1girl, solo')).toBe('1girl, solo');
  });

  it('keeps prompt syntax and case as written when clean is off', () => {
    const raw = '{{blue hair}}, 1.5::rain, night ::, source#hug, (smile:1.2), <lora:x:0.8>, Text: Stop!';
    expect(normalizeBooruTags(raw, false)).toBe(raw);
  });

  it('still trims, drops empties and dedupes exact repeats when clean is off', () => {
    expect(normalizeBooruTags(' {a} ,, {a}, A_b\n[c]', false)).toBe('{a}, A_b, [c]');
  });
});

describe('buildImagePrompt request', () => {
  it('sends the tag request kind with its cap and sampler pin', async () => {
    const spy = stubStream(sseReply('Silver_Hair'));
    await expect(buildImagePrompt({ description: 'd', kind: 'character' }, { snapshot: textSnapshot() })).resolves.toBe('silver hair');
    vi.unstubAllGlobals();
    expect(sentBody(spy)).toMatchObject({ max_tokens: 200, temperature: 0.3 });
  });

  it('returns the model syntax untouched with cleanTags off', async () => {
    stubStream(sseReply('{{Silver_Hair}}, 1.2::smile ::'));
    await expect(buildImagePrompt({ description: 'd', kind: 'character' }, { snapshot: textSnapshot(), cleanTags: false }))
      .resolves.toBe('{{Silver_Hair}}, 1.2::smile ::');
    vi.unstubAllGlobals();
  });
});

describe('buildImagePrompt user message', () => {
  const capture = async (description: string) => {
    const spy = stubStream(sseReply('a tag'));
    await buildImagePrompt({ description, kind: 'character' }, { snapshot: textSnapshot() });
    vi.unstubAllGlobals();
    return (sentBody(spy).messages as { role: string; content: string }[]).find((m) => m.role === 'user')!.content;
  };

  it('keeps the default message around a description that reads as no value', async () => {
    await expect(capture('N/A')).resolves.toBe('Description:\nN/A');
  });

  it('sends the description alone, never the subject name', async () => {
    // A name comes back as a tag ("dean wolfram"), which no image model knows.
    const sent = await capture('a tall man in a grey coat');
    expect(sent).toContain('a tall man in a grey coat');
    expect(sent).not.toContain('Name:');
  });
});

describe('an edited user message', () => {
  const capture = async (userPrompt: string) => {
    const spy = stubStream(sseReply('a tag'));
    await buildImagePrompt({ description: 'a grey tower', kind: 'location' }, { snapshot: textSnapshot(), userPrompt });
    vi.unstubAllGlobals();
    return (sentBody(spy).messages as { role: string; content: string }[]).find((m) => m.role === 'user')?.content;
  };

  it('goes out filled in, without the blank lines around it', async () => {
    await expect(capture('\n\nTag <SUBJECT DESCRIPTION>\n\n')).resolves.toBe('Tag a grey tower');
  });

  it('goes out empty when it holds nothing, not as the default', async () => {
    await expect(capture('  ')).resolves.toBe('');
  });
});

describe('Subject Header in the image-prompt request', () => {
  it.each(['character', 'location', 'world'] as const)('renders %s guidance through the shared Header path', async kind => {
    const fetchMock = stubStream(() => sseResponse(sseReply('a tag')));
    try {
      for (const [tagPrompt, expected] of [
        [undefined, DEFAULT_TAG_PROMPT.replace('<SUBJECT>', SUBJECT_GUIDANCE[kind])],
        ['Before<SUBJECT|format=xml|header="image subject">After', `Before\n<image_subject>\n${SUBJECT_GUIDANCE[kind]}\n</image_subject>\nAfter`],
        ['<SUBJECT|format=xml>', SUBJECT_GUIDANCE[kind]],
        ['<SUBJECT|format=markdown|header="image subject">', `\n## Image Subject\n${SUBJECT_GUIDANCE[kind]}\n`],
      ]) {
        await buildImagePrompt({ description: 'A river town', kind }, { snapshot: textSnapshot(), tagPrompt });
        const request = JSON.parse(fetchMock.mock.lastCall![1].body as string) as { messages: { content: string }[] };
        expect(request.messages[0].content).toBe(expected);
      }
    } finally { vi.unstubAllGlobals(); }
  });
});
