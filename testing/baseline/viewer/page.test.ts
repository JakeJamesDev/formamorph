// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { textKey } from './runLoader.mjs';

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

  const openRun = async (arms: string[]) => {
    window.history.replaceState(null, '', '/run/p/1');
    document.body.innerHTML = '<div id="app"></div>';
    const header = {
      probe: 'p', date: '2026-12-10T00:00:00Z', commit: 'abc', arms: arms.map((id) => ({ id })),
      metrics: [{ id: 'm', label: 'Score', tip: 'A score.', better: 'higher', primary: true }],
    };
    const records = arms
      .map((arm, i) => JSON.stringify({ case: 'c1', arm, input: 'in', request: { messages: [{ role: 'user', content: 'hi' }] }, output: `out ${arm}`, metrics: { m: i + 1 } }))
      .join('\n');
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ id: 'p/1', header, records, tokens: null, stars: [] }) })));
    await import('./page.mjs');
    await vi.waitFor(() => expect(document.querySelectorAll('.col')).toHaveLength(arms.length));
  };
  const rowPills = () => [...document.querySelectorAll('.case-row .pill')].map((p) => p.textContent);

  it('swaps between three or more arms and shows the open arm in the case list', async () => {
    await openRun(['a', 'b', 'c']);
    expect(document.querySelector('.run')?.classList.contains('swap')).toBe(true);
    expect(rowPills()).toEqual(['1']);
    document.querySelector<HTMLButtonElement>('button[data-tab="c"]')?.click();
    expect([...document.querySelectorAll<HTMLElement>('.col.active')].map((c) => c.dataset.arm)).toEqual(['c']);
    expect(rowPills()).toEqual(['3']);
    expect(new URL(window.location.href).searchParams.get('arm')).toBe('c');
  });

  it('keeps two arms side by side', async () => {
    await openRun(['a', 'b']);
    expect(document.querySelector('.run')?.classList.contains('swap')).toBe(false);
    expect(rowPills()).toEqual(['a 1', 'b 2']);
  });

  it('shows the run before its token counts arrive, then fills them in without closing a section', async () => {
    window.history.replaceState(null, '', '/run/p/1');
    document.body.innerHTML = '<div id="app"></div>';
    const header = { probe: 'p', date: '2026-12-10T00:00:00Z', commit: 'abc', arms: [{ id: 'a' }, { id: 'b' }] };
    const records = ['a', 'b'].map((arm) => JSON.stringify({ case: 'c1', arm, request: { messages: [{ role: 'user', content: 'hi' }] }, output: 'out' })).join('\n');
    let arrive = (_tokens: object) => {};
    const tokens = new Promise<object>((resolve) => { arrive = resolve; });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
      ok: true, json: async () => (url.startsWith('/api/tokens/') ? tokens : { id: 'p/1', header, records, tokens: null, unmeasured: 2, stars: [] }),
    })));
    await import('./page.mjs');
    await vi.waitFor(() => expect(document.querySelector('.measuring')?.textContent).not.toBe(''));
    const section = document.querySelector<HTMLDetailsElement>('details.section')!;
    expect(section.querySelector('.size')?.textContent).toBe('? tok');
    section.open = true;
    arrive({ baseline: 0, counts: { [textKey('hi')]: 7, [textKey('out')]: 3 } });
    await vi.waitFor(() => expect(section.querySelector('.size')?.textContent).toBe('7 tok'));
    expect(section.isConnected && section.open).toBe(true);
    expect(document.querySelector('.measuring')?.textContent).toBe('');
  });
});
