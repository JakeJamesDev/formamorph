// @vitest-environment jsdom
// What the one Steam switch sets, read through the modules that act on it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// Loaded here once, so no test pays the first transform of the graph it reloads.
import '@/services/UpdateService';
import '@/lib/textEndpointPresets';
import '@/lib/usageReports';
import '@/lib/hostedAi/hostedCopy';
import '@/lib/surface/surfaceRoute';

/** A fresh module graph under `env`; each test imports the modules it reads. */
function build(env: Record<string, string> = {}) {
  vi.resetModules();
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
}
const flagsOf = async (env: Record<string, string> = {}) => {
  build(env);
  return import('@/lib/featureFlags');
};

const capabilities = (flags: typeof import('@/lib/featureFlags')) => ({
  community: flags.COMMUNITY_ENABLED,
  formamorphAi: flags.FORMAMORPH_AI_ENABLED,
  patreon: flags.PATREON_OFFERS_ENABLED,
  usage: flags.USAGE_REPORTS_ENABLED,
  avatars: flags.AVATARS_ENABLED,
  selfUpdate: flags.SELF_UPDATE_ENABLED,
  demoAi: flags.DEMO_AI_ENABLED,
});

const steam = { VITE_STEAM_BUILD: 'true' };

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.location.hash = '';
  window.formamorphDesktop = { update: {} } as unknown as Window['formamorphDesktop'];
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  delete (window as { formamorphDesktop?: unknown }).formamorphDesktop;
});

describe('the capabilities of each build', () => {
  it('turns everything on in a build with no switch', async () => {
    const flags = await flagsOf();
    expect(capabilities(flags)).toEqual({ community: true, formamorphAi: true, patreon: true, usage: true, avatars: true, selfUpdate: true, demoAi: true });
  });

  it('keeps the old community switch for the other builds', async () => {
    const flags = await flagsOf({ VITE_ENABLE_COMMUNITY: 'false' });
    expect(capabilities(flags)).toEqual({ community: false, formamorphAi: false, patreon: false, usage: false, avatars: true, selfUpdate: true, demoAi: true });
  });

  it('leaves only Formamorph AI in a Steam build', async () => {
    const flags = await flagsOf(steam);
    expect(capabilities(flags)).toEqual({ community: false, formamorphAi: true, patreon: false, usage: false, avatars: false, selfUpdate: false, demoAi: false });
  });

  it('shows the Steam build on a dev route for the rest of the tab, until another route ends it', async () => {
    window.location.hash = '#dev?view=mainMenu&edition=steam';
    expect((await flagsOf()).STEAM_BUILD).toBe(true);
    window.location.hash = '#dev?view=mainMenu';
    expect((await flagsOf()).STEAM_BUILD).toBe(true);
    window.location.hash = '#dev?edition=standard';
    expect((await flagsOf()).STEAM_BUILD).toBe(false);
  });
});

describe('a Steam build', () => {
  it('holds no Demo AI address', async () => {
    build(steam);
    const defaults = await import('@/contexts/settingsDefaults');
    const presets = await import('@/lib/textEndpointPresets');
    expect(defaults.HOSTED_ENDPOINT).toBe('');
    expect(presets.DEFAULT_TEXT_ENDPOINT_VALUES.endpoint).toBe('');
  });

  it('reads a stored or deleted choice of the Demo AI as the built-in engine', async () => {
    build(steam);
    const presets = await import('@/lib/textEndpointPresets');
    const stored = presets.textEndpointPresetCodec.parse(JSON.stringify({ activeId: 'default', presets: [] }));
    expect(stored.activeId).toBe(presets.BUILTIN_ENGINE_PRESET_ID);
    expect(presets.valuesForId(stored, 'default')).toEqual(presets.BUILTIN_ENGINE_VALUES);
    expect(presets.valuesForId(stored, 'gone')).toEqual(presets.BUILTIN_ENGINE_VALUES);
    const own = presets.addPreset(stored, 'own', 'Own', presets.BUILTIN_ENGINE_VALUES);
    expect(presets.deletePreset(own, 'own').activeId).toBe(presets.BUILTIN_ENGINE_PRESET_ID);
  });

  it('reports no usage and reaches no update bridge', async () => {
    const read = async (env?: Record<string, string>) => {
      build(env);
      const usage = await import('@/lib/usageReports');
      const updates = await import('@/lib/updates/updateBridge');
      return { usage: usage.usageServerAvailable(), bridge: updates.updateBridge() !== null };
    };
    expect(await read()).toEqual({ usage: true, bridge: true });
    expect(await read(steam)).toEqual({ usage: false, bridge: false });
  });

  it('asks GitHub for no release notes', async () => {
    const fetchMock = vi.fn(async () => new Response('[]'));
    vi.stubGlobal('fetch', fetchMock);
    build(steam);
    const releases = await import('@/services/UpdateService');
    expect(await releases.releaseBodies('3.7.0', 100)).toEqual({ live: null, cached: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('opens no community screen from a help route', async () => {
    const ids = ['community', 'feedbackHub.bugs', 'corrections', 'profile', 'auth'];
    const resolved = async (env?: Record<string, string>) => {
      build(env);
      const { resolveSurface } = await import('@/lib/surface/surfaceRoute');
      return ids.filter((id) => resolveSurface(id) !== null);
    };
    expect(await resolved()).toEqual(ids);
    expect(await resolved(steam)).toEqual([]);
  });

  it('puts no Patreon or update button on a Formamorph AI state', async () => {
    const buttons = async (env?: Record<string, string>) => {
      build(env);
      const { hostedStateCopy } = await import('@/lib/hostedAi/hostedCopy');
      return (['locked', 'exhausted', 'outdated'] as const).flatMap((state) => {
        const copy = hostedStateCopy(state);
        return [copy?.action?.kind, copy?.extra?.kind].filter(Boolean);
      });
    };
    expect(await buttons()).toEqual(['patreon', 'switchBack', 'patreon', 'update']);
    expect(await buttons(steam)).toEqual(['switchBack']);
  });
});
