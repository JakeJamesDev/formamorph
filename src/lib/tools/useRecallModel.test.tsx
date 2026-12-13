import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resetEmbeddingModel, stubEmbeddingDevice, type FakeEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import { isEmbeddingModelReady } from '@/lib/embeddingWorkerClient';
import { useRecallModel } from './useRecallModel';

let device: FakeEmbeddingDevice;
beforeEach(() => { device = stubEmbeddingDevice({ cached: true }); });
afterEach(async () => {
  await resetEmbeddingModel();
  vi.unstubAllGlobals();
});

it('opens nothing when recall goes off during the look into the cache', async () => {
  const { rerender } = renderHook(({ searches }) => useRecallModel(searches), { initialProps: { searches: true } });
  await vi.waitFor(() => expect(device.openCache).toHaveBeenCalled());
  rerender({ searches: false });
  await new Promise((resolve) => { setTimeout(resolve, 30); });
  expect(device.loads()).toBe(0);
  expect(isEmbeddingModelReady()).toBe(false);
});
