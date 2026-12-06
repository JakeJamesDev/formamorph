// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  presetStoreFromEnv, activeValues, isBuiltInActive, setActive, addPreset, renamePreset,
  deletePreset, resetPreset, updateValue, editPreset, emptyStore, DEFAULT_TEXT_ENDPOINT_VALUES, DEFAULT_TEXT_PRESET_ID,
  updateSamplerOverride, updateMaxOutputOverride, valuesForId, textEndpointPresetCodec, type TextEndpointValues,
} from './textEndpointPresets';
import { defaultEndpointSamplerOverrides } from './endpointSamplers';
import { HOSTED_ENDPOINT } from '../contexts/settingsDefaults';

const customValues: TextEndpointValues = {
  endpoint: 'https://my.host/v1',
  apiToken: 'sk-abc',
  model: 'my-model',
  contextWindowOverride: 16000,
  maxOutputOverride: { enabled: true, value: 2048 },
  samplerOverrides: defaultEndpointSamplerOverrides(),
};

describe('presetStoreFromEnv', () => {
  it('returns null when unset or malformed', () => {
    expect(presetStoreFromEnv('')).toBeNull();
    expect(presetStoreFromEnv('not json')).toBeNull();
    expect(presetStoreFromEnv('{"name":"x"}')).toBeNull(); // not an array
    expect(presetStoreFromEnv('[]')).toBeNull();
    expect(presetStoreFromEnv('[{"model":"x"}]')).toBeNull(); // no name → skipped → empty
  });

  it('seeds a preset per entry and activates the first', () => {
    const store = presetStoreFromEnv('[{"name":"Cloud","model":"gpt-x"},{"name":"Local","endpoint":"http://localhost:1234/v1"}]');
    expect(store?.presets.map((p) => p.name)).toEqual(['Cloud', 'Local']);
    expect(store?.activeId).toBe(store?.presets[0].id);
    expect(store?.presets[0].id).not.toBe(store?.presets[1].id);
    expect(store?.presets.every((preset) => !preset.values.maxOutputOverride.enabled)).toBe(true);
  });

  it('layers each entry over the built-in defaults, coercing per-field types', () => {
    const store = presetStoreFromEnv('[{"name":"Cloud","model":"gpt-x","maxTokens":"nope","contextWindowOverride":8000}]');
    const v = store!.presets[0].values;
    expect(v.model).toBe('gpt-x');
    expect(v.contextWindowOverride).toBe(8000);
    expect(v.maxOutputOverride.value).toBe(DEFAULT_TEXT_ENDPOINT_VALUES.maxOutputOverride.value); // wrong type falls back to default
    expect(v.endpoint).toBe(DEFAULT_TEXT_ENDPOINT_VALUES.endpoint); // unspecified → default
    expect(v.maxOutputOverride.enabled).toBe(false);
  });
});

describe('store operations', () => {
  it('migrates legacy user output caps as enabled but keeps the hosted Default cap fixed', () => {
    const legacy = textEndpointPresetCodec.parse(JSON.stringify({
      activeId: 'legacy',
      presets: [{ id: 'legacy', name: 'Legacy', values: { endpoint: 'https://legacy.test/v1', maxTokens: 2048 } }],
      defaultMaxTokens: 1024,
    }));

    expect(valuesForId(legacy, 'legacy').maxOutputOverride).toEqual({ enabled: true, value: 2048 });
    expect(valuesForId(legacy, DEFAULT_TEXT_PRESET_ID).maxOutputOverride).toEqual(DEFAULT_TEXT_ENDPOINT_VALUES.maxOutputOverride);

    const unchangedDefault = updateMaxOutputOverride(legacy, DEFAULT_TEXT_PRESET_ID, { enabled: false, value: 2048 });
    expect(unchangedDefault).toBe(legacy);

    const disabled = updateMaxOutputOverride(legacy, 'legacy', { enabled: false, value: 2048 });
    expect(valuesForId(disabled, 'legacy').maxOutputOverride).toEqual({ enabled: false, value: 2048 });
  });
  it('keeps disabled sampler values per endpoint, including the hosted Default', () => {
    const hosted = updateSamplerOverride(emptyStore, DEFAULT_TEXT_PRESET_ID, 'temperature', { enabled: true, value: 0 });
    const custom = updateSamplerOverride(
      addPreset(emptyStore, 'p1', 'Custom', customValues),
      'p1',
      'topK',
      { enabled: true, value: 64 },
    );

    expect(valuesForId(hosted, DEFAULT_TEXT_PRESET_ID).samplerOverrides.temperature).toEqual({ enabled: true, value: 0 });
    expect(valuesForId(custom, 'p1').samplerOverrides.topK).toEqual({ enabled: true, value: 64 });
    expect(valuesForId(custom, 'p1').samplerOverrides.temperature.enabled).toBe(false);
  });

  it('the empty store resolves to the read-only Default built-in', () => {
    expect(isBuiltInActive(emptyStore)).toBe(true);
    expect(activeValues(emptyStore)).toEqual(DEFAULT_TEXT_ENDPOINT_VALUES);
  });

  it('updateValue is a no-op while the Default built-in is active', () => {
    const next = updateValue(emptyStore, 'endpoint', 'https://hacked/v1');
    expect(next).toBe(emptyStore); // unchanged reference — the built-in is immutable
    expect(activeValues(next).endpoint).toBe(DEFAULT_TEXT_ENDPOINT_VALUES.endpoint);
  });

  it('adds a user preset, activates it, and makes it editable', () => {
    const store = addPreset(emptyStore, 'p1', 'Custom', customValues);
    expect(store.activeId).toBe('p1');
    expect(isBuiltInActive(store)).toBe(false);
    expect(activeValues(store)).toEqual({ ...customValues, maxOutputOverride: customValues.maxOutputOverride });

    const edited = updateValue(store, 'model', 'other-model');
    expect(activeValues(edited).model).toBe('other-model');
    expect(activeValues(edited).endpoint).toBe(customValues.endpoint); // siblings untouched
  });

  it('resetPreset restores a user preset to the built-in defaults', () => {
    const store = addPreset(emptyStore, 'p1', 'Custom', customValues);
    const reset = resetPreset(store, 'p1');
    expect(activeValues(reset)).toEqual(DEFAULT_TEXT_ENDPOINT_VALUES);
  });

  it('renamePreset changes only the name', () => {
    const store = renamePreset(addPreset(emptyStore, 'p1', 'Custom', customValues), 'p1', 'Renamed');
    expect(store.presets[0].name).toBe('Renamed');
    expect(store.presets[0].values).toEqual(customValues);
  });

  it('deleting the active preset falls back to the Default built-in', () => {
    const hosted = updateSamplerOverride(emptyStore, DEFAULT_TEXT_PRESET_ID, 'temperature', { enabled: true, value: 0 });
    const store = addPreset(hosted, 'p1', 'Custom', customValues);
    const deleted = deletePreset(store, 'p1');
    expect(deleted.activeId).toBe(DEFAULT_TEXT_PRESET_ID);
    expect(isBuiltInActive(deleted)).toBe(true);
    expect(deleted.presets).toHaveLength(0);
    expect(valuesForId(deleted, DEFAULT_TEXT_PRESET_ID).samplerOverrides.temperature).toEqual({ enabled: true, value: 0 });
    const reloaded = textEndpointPresetCodec.parse(textEndpointPresetCodec.serialize(deleted));
    expect(valuesForId(reloaded, DEFAULT_TEXT_PRESET_ID).samplerOverrides.temperature).toEqual({ enabled: true, value: 0 });
  });

  it('a ghost active id (missing preset) resolves to the Default built-in', () => {
    const ghost = setActive(addPreset(emptyStore, 'p1', 'Custom', customValues), 'does-not-exist');
    expect(isBuiltInActive(ghost)).toBe(true);
    expect(activeValues(ghost)).toEqual(DEFAULT_TEXT_ENDPOINT_VALUES);
  });

  it('layers a partial stored preset over the defaults so missing keys fall back', () => {
    const store = { activeId: 'p1', presets: [{ id: 'p1', name: 'Partial', values: { endpoint: 'https://x/v1' } as TextEndpointValues }] };
    expect(activeValues(store).endpoint).toBe('https://x/v1');
    expect(activeValues(store).maxOutputOverride).toEqual(DEFAULT_TEXT_ENDPOINT_VALUES.maxOutputOverride);
  });

  it('adds a preset without selecting it when asked', () => {
    const store = addPreset(emptyStore, 'p1', 'Custom', customValues, { select: false });
    expect(store.activeId).toBe(DEFAULT_TEXT_PRESET_ID);
    expect(valuesForId(store, 'p1').model).toBe(customValues.model);
  });
});

describe('editPreset', () => {
  const two = setActive(addPreset(addPreset(emptyStore, 'p1', 'One', customValues), 'p2', 'Two', customValues), 'p1');

  it('edits the preset it names, not the active one', () => {
    const edited = editPreset(two, 'p2', () => ({ model: 'other', contextWindowOverride: null }));
    expect(valuesForId(edited, 'p2').model).toBe('other');
    expect(valuesForId(edited, 'p2').contextWindowOverride).toBeNull();
    expect(valuesForId(edited, 'p1')).toEqual(valuesForId(two, 'p1'));
    expect(edited.activeId).toBe('p1');
  });

  it('gives the change the preset values it applies to', () => {
    const edited = editPreset(two, 'p2', (values) => ({ maxOutputOverride: { ...values.maxOutputOverride, enabled: false } }));
    expect(valuesForId(edited, 'p2').maxOutputOverride).toEqual({ enabled: false, value: 2048 });
  });

  it('changes only the samplers of the Default built-in, as the Settings editor does', () => {
    const edited = editPreset(two, DEFAULT_TEXT_PRESET_ID, (values) => ({
      endpoint: 'https://hacked/v1',
      samplerOverrides: { ...values.samplerOverrides, temperature: { enabled: true, value: 0.3 } },
    }));
    const values = valuesForId(edited, DEFAULT_TEXT_PRESET_ID);
    expect(values.endpoint).toBe(DEFAULT_TEXT_ENDPOINT_VALUES.endpoint);
    expect(values.samplerOverrides.temperature).toEqual({ enabled: true, value: 0.3 });
  });

  it('leaves the store as it is for an id that names no preset', () => {
    expect(editPreset(two, 'gone', () => ({ model: 'x' }))).toBe(two);
  });
});

// Each case rebuilds the module under its own VITE_DEFAULT_ENDPOINT, because the name follows the build.
describe('the Default preset name follows the hosted URL', () => {
  const load = async (defaultEndpoint: string) => {
    // The rebuilt module keeps the started catalog instance, which reads the preset names.
    const instance = await import('@/i18n/instance');
    vi.resetModules();
    vi.doMock('@/i18n/instance', () => instance);
    vi.stubEnv('VITE_DEFAULT_ENDPOINT', defaultEndpoint);
    return import('./textEndpointPresets');
  };
  const setDesktop = (on: boolean) => {
    const w = window as unknown as { formamorphDesktop?: unknown };
    if (on) w.formamorphDesktop = {};
    else delete w.formamorphDesktop;
  };
  afterEach(() => { vi.unstubAllEnvs(); setDesktop(false); });

  it('reads Demo AI in the preset list on the hosted URL', async () => {
    const m = await load('');
    expect(m.builtinTextPresets()).toEqual([{ id: m.DEFAULT_TEXT_PRESET_ID, name: 'Demo AI' }, { id: m.FORMAMORPH_AI_PRESET_ID, name: 'Formamorph AI' }]);
  });

  it('reads Default in the preset list when the build overrides the default endpoint', async () => {
    const m = await load('http://localhost:1234/v1');
    expect(m.builtinTextPresets()).toEqual([{ id: m.DEFAULT_TEXT_PRESET_ID, name: 'Default' }, { id: m.FORMAMORPH_AI_PRESET_ID, name: 'Formamorph AI' }]);
  });

  it('treats the hosted URL written in full as the hosted build', async () => {
    const m = await load(`${HOSTED_ENDPOINT}/chat/completions`);
    expect(m.defaultPresetName()).toBe('Demo AI');
  });

  it('names the active preset by the same rule, ghost ids included', async () => {
    const hosted = await load('');
    const user = { id: 'p1', name: 'Mine', values: { ...hosted.DEFAULT_TEXT_ENDPOINT_VALUES, endpoint: HOSTED_ENDPOINT } };
    const store = { activeId: hosted.DEFAULT_TEXT_PRESET_ID, presets: [user] };
    expect(hosted.textPresetName(store, hosted.DEFAULT_TEXT_PRESET_ID)).toBe('Demo AI');
    expect(hosted.textPresetName(store, 'deleted-id')).toBe('Demo AI');
    // A user preset keeps its own name, even on the hosted URL.
    expect(hosted.textPresetName(store, 'p1')).toBe('Mine');

    const overridden = await load('http://localhost:1234/v1');
    expect(overridden.textPresetName(store, overridden.DEFAULT_TEXT_PRESET_ID)).toBe('Default');
    expect(overridden.textPresetName(store, 'deleted-id')).toBe('Default');
  });

  it('keeps the engine named Built-In Engine beside the Demo AI on desktop', async () => {
    setDesktop(true);
    const m = await load('');
    expect(m.builtinTextPresets().map((p) => p.name)).toEqual(['Built-In Engine', 'Demo AI', 'Formamorph AI']);
    expect(m.textPresetName(m.emptyStore, m.BUILTIN_ENGINE_PRESET_ID)).toBe('Built-In Engine');
  });

  it('keeps the preset id, so a stored active preset still resolves to the hosted endpoint', async () => {
    const m = await load('');
    const stored = m.textEndpointPresetCodec.parse(JSON.stringify({ activeId: 'default', presets: [] }));
    expect(m.DEFAULT_TEXT_PRESET_ID).toBe('default');
    expect(m.isBuiltInActive(stored)).toBe(true);
    expect(m.activeValues(stored).endpoint).toBe(HOSTED_ENDPOINT);
  });
});

describe('the Formamorph AI preset', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('sits next to the Demo AI as a built-in that is never stored', async () => {
    const m = await import('./textEndpointPresets');
    const store = m.setActive(m.emptyStore, m.FORMAMORPH_AI_PRESET_ID);
    expect(m.isBuiltInActive(store)).toBe(true);
    expect(store.presets).toEqual([]);
    expect(m.activeValues(store)).toEqual(m.FORMAMORPH_AI_VALUES);
    expect(m.FORMAMORPH_AI_VALUES.endpoint).toMatch(/\/hosted-ai\/chat\/completions$/);
    expect(m.FORMAMORPH_AI_VALUES.extraParams).toBeUndefined();
  });

  it('takes no edit to its endpoint, model or window, and keeps its output limit on', async () => {
    const m = await import('./textEndpointPresets');
    const id = m.FORMAMORPH_AI_PRESET_ID;
    const store = m.setActive(m.emptyStore, id);
    expect(m.editPreset(store, id, () => ({ endpoint: 'https://elsewhere.test/v1', model: 'x', contextWindowOverride: 99999, extraParams: '{}' }))).toEqual(store);
    expect(m.updateValue(store, 'endpoint', 'https://elsewhere.test/v1')).toBe(store);
    const capped = m.updateMaxOutputOverride(store, id, { enabled: false, value: 1 });
    expect(m.valuesForId(capped, id).maxOutputOverride).toEqual({ enabled: true, value: 1 });
    const tuned = m.updateSamplerOverride(store, id, 'temperature', { enabled: false, value: 2 });
    expect(m.valuesForId(tuned, id).samplerOverrides.temperature).toEqual({ enabled: false, value: 2 });
  });

  it('is absent from a build with no community server', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_API_URL_DEV', '');
    vi.stubEnv('VITE_API_URL_PROD', '');
    const m = await import('./textEndpointPresets');
    expect(m.builtinTextPresets().map((p) => p.id)).not.toContain(m.FORMAMORPH_AI_PRESET_ID);
    expect(m.isBuiltInPresetId(m.FORMAMORPH_AI_PRESET_ID)).toBe(false);
  });
});
