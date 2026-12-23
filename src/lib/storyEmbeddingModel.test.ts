// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resetEmbeddingModel, stubEmbeddingDevice, type FakeEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import { isEmbeddingModelReady } from './embeddingWorkerClient';
import { markSemanticModelTold } from './firstTimeFlowStore';
import { openModelForStory } from './storyEmbeddingModel';

let device: FakeEmbeddingDevice;
beforeEach(() => {
  localStorage.clear();
  markSemanticModelTold();
  device = stubEmbeddingDevice();
});
afterEach(async () => {
  await resetEmbeddingModel();
  vi.unstubAllGlobals();
});

it('opens no model on the device when the last use ends while the cache answers', async () => {
  device = stubEmbeddingDevice({ cached: true });
  let wanted = true;
  const opening = openModelForStory(() => wanted);
  wanted = false;
  await opening;
  expect(isEmbeddingModelReady()).toBe(false);
});

it('downloads nothing when the last use ends while the cache answers', async () => {
  let wanted = true;
  const opening = openModelForStory(() => wanted);
  wanted = false;
  await opening;
  expect(device.loads()).toBe(0);
});
