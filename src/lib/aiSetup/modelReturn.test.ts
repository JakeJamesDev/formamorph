// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { LOCAL_MODELS } from '@/lib/localModels';
import { beginModelReturn, endModelReturn, getModelReturn, noteModelReturnStage, reloadModelReturn } from './modelReturn';

const [MODEL, OTHER] = LOCAL_MODELS;

beforeEach(() => {
  localStorage.clear();
  reloadModelReturn();
});

describe('the remembered switch', () => {
  it('survives a restart with its stage', () => {
    beginModelReturn(MODEL, 'fetch');
    noteModelReturnStage(MODEL.fileName, 'paused');
    reloadModelReturn();
    expect(getModelReturn()).toEqual({ model: MODEL, stage: 'paused' });
  });

  it('stays ended after a restart', () => {
    beginModelReturn(MODEL, 'fetch');
    endModelReturn();
    reloadModelReturn();
    expect(getModelReturn()).toBeNull();
  });

  it('ignores what happens to another model', () => {
    beginModelReturn(MODEL, 'fetch');
    noteModelReturnStage(OTHER.fileName, 'loadFailed');
    endModelReturn(OTHER.fileName);
    expect(getModelReturn()).toEqual({ model: MODEL, stage: 'fetch' });
    endModelReturn(MODEL.fileName);
    expect(getModelReturn()).toBeNull();
  });

  it.each([
    ['a model that left the catalog', '{"fileName":"gone.gguf","stage":"fetch"}'],
    ['an unknown stage', JSON.stringify({ fileName: MODEL.fileName, stage: 'elsewhere' })],
    ['broken text', '{'],
  ])('reads %s as no switch', (_name, stored) => {
    localStorage.setItem('FORMAMORPH_modelReturn', stored);
    reloadModelReturn();
    expect(getModelReturn()).toBeNull();
  });
});
