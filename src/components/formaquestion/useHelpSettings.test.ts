// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { changeHelpSettings, currentHelpSettings, storeMascots, useHelpSettings } from './useHelpSettings';
import { DEFAULT_HELP_SETTINGS } from '@/lib/formaquestion/helpSettings';
import { defaultMascotRig } from '@/lib/formaquestion/mascot';
import { buildMascotCardData } from '@/lib/formaquestion/mascotCard';
import { deleteMascotPreset, renameMascotPreset, selectMascotPreset, type MascotPreset } from '@/lib/formaquestion/mascotPresets';
import { createSupporterMascotSync } from '@/lib/formaquestion/supporterMascotSync';
import { onLibraryWrite } from '@/lib/libraryWriteSignal';
import type { SupporterContentSnapshot } from '@/lib/supporterContent/supporterContent';

const KEY = 'FORMAMORPH_helpSettings';

beforeEach(() => {
  localStorage.clear();
});

describe('useHelpSettings', () => {
  it('gives every instance the same settings, so a change in one reaches the other', () => {
    const first = renderHook(() => useHelpSettings());
    const second = renderHook(() => useHelpSettings());

    act(() => first.result.current[1]({ historyLength: 7 }));

    expect(second.result.current[0].historyLength).toBe(7);
    expect(currentHelpSettings().historyLength).toBe(7);
  });

  it('reads the defaults while nothing is stored, and writes nothing until a change', () => {
    const { result } = renderHook(() => useHelpSettings());

    expect(result.current[0]).toEqual(DEFAULT_HELP_SETTINGS);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('stores a change, and a later mount reads it back', () => {
    const first = renderHook(() => useHelpSettings());
    act(() => first.result.current[1]({ historyLength: 9 }));
    first.unmount();

    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}').historyLength).toBe(9);
    expect(renderHook(() => useHelpSettings()).result.current[0].historyLength).toBe(9);
  });

  it('follows storage that changed under it', () => {
    const { result } = renderHook(() => useHelpSettings());
    act(() => result.current[1]({ historyLength: 3 }));

    act(() => {
      localStorage.clear();
      window.dispatchEvent(new Event('storage'));
    });

    expect(result.current[0]).toEqual(DEFAULT_HELP_SETTINGS);
  });

  it('keeps a change for the session when storage refuses the write', () => {
    const { result } = renderHook(() => useHelpSettings());
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error('blocked'); };
    try {
      act(() => result.current[1]({ historyLength: 5 }));
    } finally {
      Storage.prototype.setItem = original;
    }

    expect(result.current[0].historyLength).toBe(5);
  });

  it('reads the defaults on a fresh mount when storage is blocked, whatever an earlier mount changed', () => {
    const first = renderHook(() => useHelpSettings());
    act(() => first.result.current[1]({ historyLength: 6 }));
    first.unmount();
    const blocked = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('blocked', 'SecurityError'); });
    try {
      expect(renderHook(() => useHelpSettings()).result.current[0]).toEqual(DEFAULT_HELP_SETTINGS);
    } finally {
      blocked.mockRestore();
    }
  });
});

describe('the library-write signal', () => {
  const mine: MascotPreset = { id: 'mine', name: 'Mine', rig: defaultMascotRig() };
  const presets = () => currentHelpSettings().mascotPresets;
  /** How many times `run` raises the signal, starting with one custom Mascot stored. */
  async function raises(run: () => void | Promise<void>): Promise<number> {
    changeHelpSettings({ mascotPresets: { activeId: 'mine', mascots: [mine] } });
    const heard = vi.fn();
    const stop = onLibraryWrite(heard);
    await run();
    stop();
    return heard.mock.calls.length;
  }

  it.each<[string, () => void]>([
    ['is added', () => storeMascots([{ ...mine, id: 'new' }])],
    ['is renamed', () => changeHelpSettings({ mascotPresets: renameMascotPreset(presets(), 'mine', 'Renamed') })],
    ['is deleted', () => changeHelpSettings({ mascotPresets: deleteMascotPreset(presets(), 'mine') })],
  ])('is raised once when a custom Mascot %s', async (_name, run) => {
    expect(await raises(run)).toBe(1);
  });

  it.each<[string, () => void]>([
    ['another help setting', () => changeHelpSettings({ historyLength: 7 })],
    ['the active Mascot', () => changeHelpSettings({ mascotPresets: selectMascotPreset(presets(), 'default') })],
  ])('is not raised by a change to %s', async (_name, run) => {
    const before = currentHelpSettings();
    expect(await raises(run)).toBe(0);
    expect(currentHelpSettings()).not.toEqual(before);
  });

  it('is not raised when the Supporter Mascot sync adds or removes a Mascot', async () => {
    const snapshot: SupporterContentSnapshot = { status: 'ready', qualifies: true, entitled: [], installed: [{ id: 'nova', kind: 'mascot', revision: 1 }] };
    const card = buildMascotCardData('Nova', defaultMascotRig(), () => 'data:image/png;base64,eA==', '3.0.1');
    const content = { ...card, images: card.images.map((dataUrl, seed) => ({ dataUrl, seed, version: 1, sourceWidth: 8, sourceHeight: 8 })) };
    const sync = createSupporterMascotSync({
      content: { subscribe: () => () => {}, getSnapshot: () => snapshot, readItem: async () => content },
      accountId: () => 'account-1',
      readStore: presets,
      writeStore: (mascotPresets) => changeHelpSettings({ mascotPresets }),
    });

    expect(await raises(async () => {
      await sync.sync();
      expect(presets().mascots.map(({ name }) => name)).toEqual(['Mine', 'Nova']);
      snapshot.installed = [];
      await sync.sync();
      expect(presets().mascots.map(({ name }) => name)).toEqual(['Mine']);
    })).toBe(0);
  });
});
