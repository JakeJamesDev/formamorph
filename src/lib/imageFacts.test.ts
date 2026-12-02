import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImageFacts } from './imageScan';

const read = vi.fn<(url: string) => Promise<ImageFacts | null>>();
vi.mock('./imageOptimWorkerClient', () => ({ factsInWorker: (url: string) => read(url) }));

const facts = (width: number): ImageFacts => ({ size: { width, height: 10 }, box: null });

// The cache and the decode queue are module state, so each test loads a fresh copy.
async function load() {
  vi.resetModules();
  return import('./imageFacts');
}

beforeEach(() => {
  read.mockReset();
});

describe('imageFacts', () => {
  it('reads each image in the image worker', async () => {
    read.mockResolvedValue(facts(7));
    const { imageFacts } = await load();
    await expect(imageFacts('data:image/png;base64,AAAA')).resolves.toEqual(facts(7));
    expect(read).toHaveBeenCalledWith('data:image/png;base64,AAAA');
  });

  it('reads a large world\'s images once, however often the editor opens', async () => {
    read.mockImplementation(async (url) => facts(url.length));
    const { imageFacts } = await load();
    const sources = Array.from({ length: 600 }, (_, i) => `data:image/png;base64,${i}`);
    for (let open = 0; open < 3; open++) await Promise.all(sources.map(imageFacts));
    expect(read).toHaveBeenCalledTimes(600);
  });

  it('decodes at most four images at once', async () => {
    let inFlight = 0;
    let most = 0;
    read.mockImplementation(async () => {
      most = Math.max(most, ++inFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      inFlight--;
      return facts(1);
    });
    const { imageFacts } = await load();
    await Promise.all(Array.from({ length: 20 }, (_, i) => imageFacts(`data:${i}`)));
    expect(read).toHaveBeenCalledTimes(20);
    expect(most).toBe(4);
  });
});
