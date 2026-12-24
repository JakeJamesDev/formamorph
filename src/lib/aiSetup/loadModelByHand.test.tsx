// A model that the player loads by hand while another one downloads. The shell is fake.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { LOCAL_MODELS } from '@/lib/localModels';
import { loadModelByHand, receiveAiSetupProgress, resetAiSetup, startAiSetupDownload, useAiSetup } from './aiSetupStore';

const MODEL = LOCAL_MODELS[0];
let calls: string[];
let loadFails: boolean;

beforeEach(() => {
  calls = [];
  loadFails = false;
  resetAiSetup();
  window.formamorphDesktop = {
    llm: {
      download: () => new Promise(() => {}),
      setDownloadLoads: async (fileName: string, loads: boolean) => { calls.push(`${fileName} loads ${loads}`); },
      load: async (ref: string) => {
        calls.push(`load ${ref}`);
        if (loadFails) throw new Error('no memory');
      },
    },
    // Only the bridge members the store calls.
  } as unknown as Window['formamorphDesktop'];
});
afterEach(() => { delete (window as { formamorphDesktop?: unknown }).formamorphDesktop; });

const phase = () => renderHook(() => useAiSetup()).result.current.phase;
const finish = () => receiveAiSetupProgress({ fileName: MODEL.fileName, received: 1, total: 1, done: true });

describe('a load by hand', () => {
  it('stops the running download from loading over it, before the load starts', async () => {
    void startAiSetupDownload(MODEL);
    await loadModelByHand('mine.gguf');
    expect(calls).toEqual([`${MODEL.fileName} loads false`, 'load mine.gguf']);
    finish();
    expect(phase()).toBe('choose');
  });

  it('lets the download load again when it fails', async () => {
    loadFails = true;
    void startAiSetupDownload(MODEL);
    await expect(loadModelByHand('mine.gguf')).rejects.toThrow('no memory');
    expect(calls.at(-1)).toBe(`${MODEL.fileName} loads true`);
    finish();
    expect(phase()).toBe('loading');
  });

  it('never makes a download load that was started with Auto-Load off', async () => {
    loadFails = true;
    void startAiSetupDownload(MODEL, { autoLoad: false });
    await expect(loadModelByHand('mine.gguf')).rejects.toThrow('no memory');
    expect(calls).toEqual(['load mine.gguf']);
  });

  it('only loads when nothing downloads', async () => {
    await loadModelByHand('mine.gguf');
    expect(calls).toEqual(['load mine.gguf']);
  });
});
