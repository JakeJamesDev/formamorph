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

describe('probe viewer run page', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    window.history.replaceState(null, '', '/');
  });

  it("names the run header's settings", async () => {
    window.history.replaceState(null, '', '/run/p/1');
    document.body.innerHTML = '<div id="app"></div>';
    const header = { probe: 'p', date: '2026-12-10T00:00:00Z', commit: 'abc', arms: [{ id: 'a' }], settings: { meaning: '0.39, cap 1', module: 'f00d' } };
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ id: 'p/1', header, records: '', tokens: null, stars: [] }) })));
    await import('./page.mjs');
    await vi.waitFor(() => expect(document.querySelector('.settings')).not.toBeNull());
    expect(document.querySelector('.settings')?.textContent).toBe('Settings meaning 0.39, cap 1 · module f00d');
  });
});
