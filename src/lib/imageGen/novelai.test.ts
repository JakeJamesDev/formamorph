import { describe, it, expect, vi, afterEach } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import {
  NOVELAI_DEFAULTS,
  buildNovelAIBody,
  takesCharacterPrompts,
  toNovelAISampler,
  toNovelAIDimension,
  extractImageBytes,
  novelaiProvider,
} from './novelai';
import { ImageLimitError, ImageTokenError } from './http';
import type { ImageGenParams } from './types';

const params: ImageGenParams = {
  prompt: 'a knight, shiny armor',
  negativePrompt: 'blurry',
  width: 1024,
  height: 1024,
  steps: 28,
  cfg: 5,
  sampler: 'Euler a',
  seed: 42,
  model: 'nai-diffusion-4-5-full',
};

const ENDPOINT = 'https://image.novelai.net';

/** A one-entry ZIP the way the API sends it back. */
const zipOf = (name: string, body: string): Uint8Array => zipSync({ [name]: strToU8(body) });

/** An ArrayBuffer holding exactly `bytes` (a fflate view can sit inside a larger buffer). */
const bufferOf = (bytes: Uint8Array): ArrayBuffer => bytes.slice().buffer;

describe('toNovelAISampler', () => {
  it('maps common A1111 names onto NovelAI names', () => {
    expect(toNovelAISampler('Euler a')).toBe('k_euler_ancestral');
    expect(toNovelAISampler('Euler')).toBe('k_euler');
    expect(toNovelAISampler('DPM++ 2M')).toBe('k_dpmpp_2m');
    expect(toNovelAISampler('DPM++ SDE Karras')).toBe('k_dpmpp_sde');
    expect(toNovelAISampler('DDIM')).toBe('ddim');
  });

  it('passes a name already in NovelAI vocabulary through', () => {
    expect(toNovelAISampler('k_dpmpp_2s_ancestral')).toBe('k_dpmpp_2s_ancestral');
  });

  it('falls back to Euler Ancestral for an unknown or empty name', () => {
    expect(toNovelAISampler('dpmpp_3m_sde_gpu')).toBe('k_euler_ancestral');
    expect(toNovelAISampler('')).toBe('k_euler_ancestral');
  });
});

describe('toNovelAIDimension', () => {
  it('rounds to the nearest multiple of 64', () => {
    expect(toNovelAIDimension(830)).toBe(832);
    expect(toNovelAIDimension(1000)).toBe(1024);
    expect(toNovelAIDimension(1024)).toBe(1024);
  });

  it('clamps to NovelAI 64..1600 range', () => {
    expect(toNovelAIDimension(9000)).toBe(1600);
    expect(toNovelAIDimension(10)).toBe(64);
  });

  it('falls back to the default width when handed a non-number', () => {
    expect(toNovelAIDimension(Number.NaN)).toBe(NOVELAI_DEFAULTS.width);
  });
});

describe('takesCharacterPrompts', () => {
  it('holds for NovelAI V4, V4.5 and V5, and for a NovelAI preset with no model', () => {
    for (const model of ['nai-diffusion-4-full', 'nai-diffusion-4-5-curated', 'nai-diffusion-5-full', '']) {
      expect(takesCharacterPrompts('novelai', model)).toBe(true);
    }
  });

  it('fails for NovelAI V3 and for every other provider', () => {
    expect(takesCharacterPrompts('novelai', 'nai-diffusion-3')).toBe(false);
    expect(takesCharacterPrompts('novelai', 'nai-diffusion-3-furry')).toBe(false);
    expect(takesCharacterPrompts('a1111', 'nai-diffusion-4-5-full')).toBe(false);
    expect(takesCharacterPrompts('comfyui', '')).toBe(false);
  });
});

describe('buildNovelAIBody', () => {
  it('sends the prompt as `input` and wraps both prompts as V4 captions on a V4.5 model', () => {
    const body = buildNovelAIBody(params);
    expect(body.action).toBe('generate');
    expect(body.input).toBe('a knight, shiny armor');
    expect(body.model).toBe('nai-diffusion-4-5-full');
    expect(body.parameters.v4_prompt?.caption.base_caption).toBe('a knight, shiny armor');
    expect(body.parameters.v4_negative_prompt?.caption.base_caption).toBe('blurry');
    expect(body.parameters.negative_prompt).toBe('blurry');
    // V4+ takes its positive prompt only through the caption wrapper.
    expect(body.parameters.prompt).toBeUndefined();
    expect(body.parameters.params_version).toBe(3);
  });

  it('sends the flat prompt and no captions on a V3 model', () => {
    const body = buildNovelAIBody({ ...params, model: 'nai-diffusion-3' });
    expect(body.parameters.prompt).toBe('a knight, shiny armor');
    expect(body.parameters.v4_prompt).toBeUndefined();
    expect(body.parameters.v4_negative_prompt).toBeUndefined();
  });

  it('bumps params_version to 4 on a V5 model', () => {
    expect(buildNovelAIBody({ ...params, model: 'nai-diffusion-5-full' }).parameters.params_version).toBe(4);
    expect(buildNovelAIBody({ ...params, model: 'nai-diffusion-5-curated' }).parameters.v4_prompt).toBeDefined();
  });

  it('falls back to the default model when the preset has none', () => {
    expect(buildNovelAIBody({ ...params, model: '' }).model).toBe(NOVELAI_DEFAULTS.model);
  });

  it('rounds the size to NovelAI multiples and clamps steps and scale', () => {
    const body = buildNovelAIBody({ ...params, width: 830, height: 1700, steps: 80, cfg: 15 });
    expect(body.parameters.width).toBe(832);
    expect(body.parameters.height).toBe(1600);
    expect(body.parameters.steps).toBe(50);
    expect(body.parameters.scale).toBe(10);
    expect(buildNovelAIBody({ ...params, cfg: -3 }).parameters.scale).toBe(0);
  });

  it('omits the seed on -1 so the server randomizes, and passes a real one through', () => {
    expect(buildNovelAIBody({ ...params, seed: -1 }).parameters).not.toHaveProperty('seed');
    expect(buildNovelAIBody({ ...params, seed: 42 }).parameters.seed).toBe(42);
  });

  it('pairs the noise schedule with the sampler the way NovelAI does', () => {
    expect(buildNovelAIBody({ ...params, sampler: 'DDIM' }).parameters.noise_schedule).toBe('native');
    expect(buildNovelAIBody({ ...params, sampler: 'Euler a' }).parameters.noise_schedule).toBe('karras');
    expect(buildNovelAIBody({ ...params, sampler: 'DPM++ 2M' }).parameters.noise_schedule).toBe('karras');
  });

  it('turns each part after the first into a character prompt on V4.5 and V5', () => {
    const center = [{ x: 0.5, y: 0.5 }];
    for (const model of ['nai-diffusion-4-5-full', 'nai-diffusion-5-full']) {
      const body = buildNovelAIBody({ ...params, model, prompt: '2girls, dock | girl, red hair | girl, blue eyes' });
      expect(body.input).toBe('2girls, dock');
      expect(body.parameters.v4_prompt).toEqual({
        caption: {
          base_caption: '2girls, dock',
          char_captions: [
            { char_caption: 'girl, red hair', centers: center },
            { char_caption: 'girl, blue eyes', centers: center },
          ],
        },
        use_coords: false,
        use_order: true,
      });
      expect(body.parameters.v4_negative_prompt?.caption).toEqual({
        base_caption: 'blurry',
        char_captions: [
          { char_caption: '', centers: center },
          { char_caption: '', centers: center },
        ],
      });
      expect(body.parameters.use_coords).toBe(false);
    }
  });

  it('trims each part and skips an empty or blank one', () => {
    const body = buildNovelAIBody({ ...params, prompt: '  1girl  ||  girl, red hair  |   |' });
    expect(body.parameters.v4_prompt?.caption.base_caption).toBe('1girl');
    expect(body.parameters.v4_prompt?.caption.char_captions).toEqual([
      { char_caption: 'girl, red hair', centers: [{ x: 0.5, y: 0.5 }] },
    ]);
    expect(body.parameters.v4_negative_prompt?.caption.char_captions).toHaveLength(1);
  });

  it('splits on a bare separator too, and drops commas at the edge of each part', () => {
    const body = buildNovelAIBody({ ...params, prompt: 'masterpiece, |girl, red hair,|  , girl' });
    expect(body.input).toBe('masterpiece');
    expect(body.parameters.v4_prompt?.caption.char_captions.map((c) => c.char_caption))
      .toEqual(['girl, red hair', 'girl']);
  });

  it('sends the whole line unchanged on V3, which reads `|` as Prompt Mixing', () => {
    const line = '2girls, dock | girl, red hair | | girl';
    const body = buildNovelAIBody({ ...params, model: 'nai-diffusion-3', prompt: line });
    expect(body.parameters.prompt).toBe(line);
    expect(body.input).toBe(line);
  });

  it('sends a line with no separator as one base caption and no character prompts', () => {
    const body = buildNovelAIBody(params);
    expect(body.parameters.v4_prompt?.caption).toEqual({ base_caption: 'a knight, shiny armor', char_captions: [] });
    expect(body.parameters.v4_negative_prompt?.caption).toEqual({ base_caption: 'blurry', char_captions: [] });
    expect(buildNovelAIBody({ ...params, model: 'nai-diffusion-3' }).parameters.prompt).toBe('a knight, shiny armor');
  });

  it('asks for exactly one PNG', () => {
    const body = buildNovelAIBody(params);
    expect(body.parameters.n_samples).toBe(1);
    expect(body.parameters.image_format).toBe('png');
  });
});

describe('extractImageBytes', () => {
  it('unpacks the image out of the ZIP the API returns', () => {
    const out = extractImageBytes(zipOf('image_0.png', 'PNGBYTES'));
    expect(new TextDecoder().decode(out)).toBe('PNGBYTES');
  });

  it('prefers the image entry when the archive carries others', () => {
    const zip = zipSync({ 'metadata.json': strToU8('{}'), 'image_0.png': strToU8('PNGBYTES') });
    expect(new TextDecoder().decode(extractImageBytes(zip))).toBe('PNGBYTES');
  });

  it('falls back to the first entry rather than matching a non-PNG image name', () => {
    const zip = zipSync({ 'metadata.json': strToU8('{}'), 'image_0.webp': strToU8('WEBPBYTES') });
    expect(new TextDecoder().decode(extractImageBytes(zip))).toBe('{}');
  });

  it('passes bare image bytes through when the body is not a ZIP', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    expect(extractImageBytes(png)).toEqual(png);
  });

  it('throws on an empty archive', () => {
    expect(() => extractImageBytes(zipSync({}))).toThrow(/empty archive/);
  });
});

describe('novelaiProvider', () => {
  afterEach(() => vi.unstubAllGlobals());

  const stubOk = () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve({
        ok: true,
        status: 200,
        arrayBuffer: async () => bufferOf(zipOf('image_0.png', 'PNGBYTES')),
      } as unknown as Response);
    });
    return calls;
  };

  const stubFail = (status: number, body: string) => {
    vi.stubGlobal('fetch', () => Promise.resolve({
      ok: false,
      status,
      text: async () => body,
    } as unknown as Response));
  };

  it('posts to /ai/generate-image with a Bearer token and returns a PNG data-URL', async () => {
    const calls = stubOk();
    const url = await novelaiProvider(params, { endpointUrl: `${ENDPOINT}/`, apiToken: 'pst-abc' });
    expect(url).toMatch(/^data:image\/png;base64,/);
    expect(calls[0].url).toBe(`${ENDPOINT}/ai/generate-image`);
    expect(calls[0].init.method).toBe('POST');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer pst-abc');
    expect(JSON.parse(calls[0].init.body as string).model).toBe('nai-diffusion-4-5-full');
  });

  it('carries the abort signal into the request and rejects when it fires', async () => {
    let seen: AbortSignal | null | undefined;
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
      seen = init.signal;
      init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }));
    const controller = new AbortController();
    const pending = novelaiProvider(params, { endpointUrl: ENDPOINT, apiToken: 't', signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toThrow(/Aborted/);
    expect(seen).toBe(controller.signal);
  });

  const failure = async (apiToken = 't') =>
    novelaiProvider(params, { endpointUrl: ENDPOINT, apiToken }).then(() => { throw new Error('No failure'); }, (e: unknown) => e as Error & { details?: string });

  it('trims the token it sends', async () => {
    const calls = stubOk();
    await novelaiProvider(params, { endpointUrl: ENDPOINT, apiToken: ' pst-abc\n' });
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer pst-abc');
  });

  it.each(['', '  '])('asks for a token before it sends anything to NovelAI when the token is %j', async (apiToken) => {
    const calls = stubOk();
    const error = await failure(apiToken);
    expect(error).toBeInstanceOf(ImageTokenError);
    expect(error.message).toBe('NovelAI needs a subscription and an “API Token”.');
    expect(calls).toHaveLength(0);
  });

  it('sends without a token to a player\'s own proxy', async () => {
    const calls = stubOk();
    await novelaiProvider(params, { endpointUrl: 'https://nai.example.test', apiToken: '' });
    expect(calls).toHaveLength(1);
    expect(calls[0].init.headers).not.toHaveProperty('Authorization');
  });

  it('names a refused token on 401, with the server\'s words in the details', async () => {
    stubFail(401, JSON.stringify({ statusCode: 401, message: 'Invalid accessToken.' }));
    const error = await failure('bad');
    expect(error).toBeInstanceOf(ImageTokenError);
    expect(error.message).toBe("NovelAI didn't accept your “API Token”. Create a new one in your NovelAI account settings.");
    expect(error.details).toContain('Status: 401');
    expect(error.details).toContain('Invalid accessToken.');
  });

  it.each([402, 429])('marks a %i as the account\'s limit', async (status) => {
    stubFail(status, '');
    expect(await failure()).toBeInstanceOf(ImageLimitError);
  });

  it.each([403, 500])('leaves a %i reportable', async (status) => {
    stubFail(status, '');
    expect(await failure()).not.toHaveProperty('noReport');
  });

  it('explains an Anlas shortfall on 402', async () => {
    stubFail(402, '');
    await expect(novelaiProvider(params, { endpointUrl: ENDPOINT, apiToken: 't' })).rejects.toThrow(/Anlas/);
  });

  it('explains the concurrent-generation limit on 429', async () => {
    stubFail(429, '');
    await expect(novelaiProvider(params, { endpointUrl: ENDPOINT, apiToken: 't' }))
      .rejects.toThrow(/already generating/i);
  });

  it('surfaces the status and body for any other failure', async () => {
    stubFail(500, 'upstream exploded');
    await expect(novelaiProvider(params, { endpointUrl: ENDPOINT, apiToken: 't' }))
      .rejects.toThrow(/500[\s\S]*upstream exploded/);
  });

  it('names an HTML error page by its title, not its markup', async () => {
    stubFail(502, '<!DOCTYPE html><html><head><title>image.example.test | 502: Bad gateway</title></head><body><h1>x</h1></body></html>');
    await expect(novelaiProvider(params, { endpointUrl: ENDPOINT, apiToken: 't' }))
      .rejects.toThrow(/^[^<]*\(HTML page "image\.example\.test \| 502: Bad gateway"\)[^<]*$/);
  });
});
