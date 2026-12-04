import { useState } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const bundled = vi.hoisted(() => ({ text: null as string | null }));

// The installed build is a Patch Release of 3.10.0.
vi.mock('@/lib/version', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/version')>(),
  APP_VERSION: '3.10.1',
}));
vi.mock('virtual:whats-new-summary', () => ({ get default() { return bundled.text; } }));
vi.mock('virtual:whats-new-recent', () => ({ default: '### v3.10.1\n\n**Fixed**\n\n- Patch lead' }));
vi.mock('@/contexts/SettingsContext', () => ({
  useSettings: () => ({ updateChannel: 'stable', setUpdateChannel: vi.fn() }),
}));
vi.mock('@/components/game/MarkdownRenderer', () => ({
  MarkdownRenderer: ({ text }: { text: string }) => <div data-testid="changelog">{text}</div>,
}));

import { resetReleaseFetch } from '@/services/UpdateService';
import { WhatsNewHost } from './WhatsNewHost';
import { UpdateCheckerProvider } from '@/contexts/UpdateCheckerContext';
import { WhatsNewVersionButton } from './WhatsNewVersionButton';

const summaryMd = (lead: string, title: string) => [
  `# Formamorph ${title}`, '', lead, '',
  '## Major', '',
  '- ⏳ **Since Last Turn** — a tray lists what you did.', '',
  '## Fixes', '',
  'Fixed things, and more.',
].join('\n');

const release = (tag: string, body: string) =>
  ({ tag_name: tag, name: tag, body, prerelease: false, draft: false, assets: [], published_at: '' });
type Release = ReturnType<typeof release>;

function serveReleases(reply: Release[] | 'offline') {
  vi.stubGlobal('fetch', vi.fn(() => (reply === 'offline'
    ? Promise.reject(new TypeError('Failed to fetch'))
    : Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify(reply) }))));
}

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <UpdateCheckerProvider>
      <WhatsNewHost open={open} onOpenChange={setOpen}>
        <WhatsNewVersionButton />
      </WhatsNewHost>
    </UpdateCheckerProvider>
  );
}

async function openWhatsNew() {
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'What’s New' }));
  return screen.findByRole('dialog');
}

/** The patch's own GitHub body: changelog leads, never a Release Summary. */
const PATCH = release('v3.10.1', '### Fixed\n\n- Patch lead');

beforeEach(() => {
  resetReleaseFetch();
  localStorage.clear();
  bundled.text = summaryMd('From the bundle.', 'v3.10.0');
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('What’s New on a Patch Release', () => {
  it('shows the Feature Release summary from GitHub under the installed version', async () => {
    serveReleases([PATCH, release('v3.10.0', summaryMd('From GitHub.', 'v3.10.0'))]);
    const dialog = await openWhatsNew();
    expect(await within(dialog).findByText('From GitHub.')).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: 'v3.10.1' })).toBeInTheDocument();
    expect(within(dialog).getByRole('tab', { name: 'What’s New' })).toHaveAttribute('aria-selected', 'true');
  });

  it('shows the cached Feature Release body before the bundled one when offline', async () => {
    localStorage.setItem('FORMAMORPH_updateCache', JSON.stringify({
      fetchedAt: 0, releases: [PATCH, release('v3.10.0', summaryMd('From the cache.', 'v3.10.0'))],
    }));
    serveReleases('offline');
    const dialog = await openWhatsNew();
    expect(await within(dialog).findByText('From the cache.')).toBeInTheDocument();
  });

  it('shows the bundled Feature Release summary when offline with no cache', async () => {
    serveReleases('offline');
    const dialog = await openWhatsNew();
    expect(await within(dialog).findByText('From the bundle.')).toBeInTheDocument();
  });

  it('never takes a summary titled for the patch itself', async () => {
    serveReleases([release('v3.10.1', summaryMd('Patch summary.', 'v3.10.1')), release('v3.10.0', summaryMd('Titled wrong.', 'v3.10.1'))]);
    const dialog = await openWhatsNew();
    expect(await within(dialog).findByText('From the bundle.')).toBeInTheDocument();
    expect(within(dialog).queryByText('Patch summary.')).not.toBeInTheDocument();
  });
});
