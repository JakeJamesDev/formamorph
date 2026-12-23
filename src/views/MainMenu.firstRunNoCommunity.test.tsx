import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { renderMainMenu } from '@/test/mainMenu';

vi.mock('@/lib/featureFlags', () => ({ COMMUNITY_ENABLED: false }));
vi.mock('./VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('shows the first-run step in a build with the community server off', async () => {
  renderMainMenu({ introSeenAtLaunch: false });

  expect(await screen.findByRole('dialog', { name: 'Emberwatch' })).toBeInTheDocument();
});
