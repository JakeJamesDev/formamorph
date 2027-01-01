// A Steam build with Formamorph AI on, at the network level: from launch through a turn, no usage report and no
// community request leaves the app.
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderAppShell } from '@/test/appShell';
import type { StoredWorldRecord } from '@/services/WorldStorageService';
import type { AuthUser } from '@/types';

vi.hoisted(() => {
  vi.stubEnv('VITE_STEAM_BUILD', 'true');
  // Usage reports leave a production build only.
  vi.stubEnv('PROD', true);
});
// WebGL rendering is outside what jsdom runs.
vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

afterEach(() => { cleanup(); });

const world = {
  id: 'shell-world', name: 'Shell World',
  data: {
    version: __APP_VERSION__,
    worldOverview: { name: 'Shell World', description: '', author: '', systemPrompt: '', tags: [] },
    stats: [], entities: [], statUpdates: [], traits: [],
    locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }],
  },
  // The world payload is loose; the full World type asks for fields this test never reads.
} as unknown as StoredWorldRecord;

describe('a Steam build with Formamorph AI on', () => {
  it('sends the turn to Formamorph AI and nothing else to the server or to GitHub', async () => {
    const shell = await renderAppShell({
      worlds: [world],
      signedIn: { id: 1, username: 'player' } as AuthUser,
      beforeRender: () => {
        localStorage.setItem('FORMAMORPH_textEndpointPresets', JSON.stringify({ activeId: 'formamorph-ai', presets: [] }));
      },
    });
    fireEvent.click(await screen.findByText('Shell World'));
    fireEvent.click(await screen.findByRole('button', { name: 'Quick Start' }));
    await waitFor(() => expect(shell.surfaces().screen).toBe('gameViewer'));
    await shell.settle();
    fireEvent.click(await screen.findByRole('button', { name: 'Send' }));
    await waitFor(() => expect(shell.requests('/hosted-ai/chat/completions').length).toBeGreaterThan(0));
    await shell.settle();
    window.dispatchEvent(new Event('focus'));
    await shell.settle();

    // `path` drops the API origin, so a server call starts with `/`; another origin keeps its full address.
    // A relative path is a file of the app itself.
    const strays = shell.fetchLog.filter((call) => !call.path.startsWith('./') && !call.path.startsWith('/hosted-ai/'));
    expect(strays.map((call) => `${call.method} ${call.path}`)).toEqual([]);
  });
});
