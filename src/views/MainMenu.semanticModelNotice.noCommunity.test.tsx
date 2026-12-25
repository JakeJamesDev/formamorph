import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { markTutorialSeen, resetTutorials, TUTORIALS } from '@/lib/tutorials';
import { resetEmbeddingModel, stubEmbeddingDevice } from '@/test/fakeEmbeddingWorker';
import { renderMainMenu } from '@/test/mainMenu';

vi.mock('@/lib/featureFlags', () => ({ COMMUNITY_ENABLED: false }));
vi.mock('./VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

beforeEach(() => {
  localStorage.clear();
  resetTutorials();
  TUTORIALS.filter((t) => t.screen === 'mainMenu').forEach((t) => markTutorialSeen(t.id));
  stubEmbeddingDevice();
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"data":[]}', { status: 200 })));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
  cleanup();
  await resetEmbeddingModel();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('tells the player about the Semantic Model in a build without the community server', async () => {
  renderMainMenu();
  expect(await screen.findByRole('region', { name: 'Semantic Model' })).toBeInTheDocument();
});
