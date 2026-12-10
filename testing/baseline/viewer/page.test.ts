// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

const run = { id: 'p/1', probe: 'p', date: '2026-12-10T00:00:00Z', commit: 'abc1234567', dirty: true, model: 'm', arms: ['a', 'b'], cases: 2, records: 4 };

describe('probe viewer home page', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('gives a dirty run its tooltip text, not a placeholder', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.stubGlobal('fetch', vi.fn(async () => ({ json: async () => [run] })));
    await import('./page.mjs');
    await vi.waitFor(() => expect(document.querySelector('.dirty')).not.toBeNull());
    const title = document.querySelector('.dirty')?.getAttribute('title') ?? '';
    expect(title).toMatch(/uncommitted changes/);
    expect(title).not.toContain('${');
  });
});
