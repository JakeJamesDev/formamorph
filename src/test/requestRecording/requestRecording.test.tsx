/**
 * The app's requests as they were before the added text moved into the prompts. Every request is built from
 * fixed inputs and compared whole with `recorded.json`. `npm run record:requests` records them again.
 *
 * End condition: remove this folder and the script after the release that ships the Locked Chips.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ReactNode } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SettingsProvider, useSettings, type ThinkingMode } from '@/contexts/SettingsContext';
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';
import { BUILTIN_PRESETS } from '@/lib/promptPresets';
import { PROMPT_TEXT_KEYS } from '@/lib/presetFields';
import type { AiSettingsSnapshot } from '@/lib/aiRequest/aiRequestSpec';
import { requestAiText } from '@/lib/aiRequest/aiText';
import { summarizeDescription } from '@/lib/summarize';
import { bridgeDescription } from '@/lib/bridgeDescription';
import { buildImagePrompt } from '@/lib/imagePrompt';
import { itemDescriptionPass } from '@/lib/turnPipeline/turnPasses';
import { emptyTurnMaterial } from '@/lib/turnPipeline/turnPlan';
import { PARITY_PROMPTS } from '@/lib/turnPipeline/parityTestInputs';
import { testInput } from '@/lib/turnPipeline/turnTestInputs';
import { VARIANTS, flatten, turnRequests, type FlatRequest, type Settings } from './cases';
import { decode, encode, firstDifference, serialize, type Recording, type RecordingFile } from './recordingFile';

vi.mock('@/lib/reasoningEffort', async () => {
  const actual = await vi.importActual<typeof import('@/lib/reasoningEffort')>('@/lib/reasoningEffort');
  return { ...actual, detectReasoningCapability: vi.fn().mockResolvedValue(null) };
});
vi.mock('@/lib/aiRequest/aiText', () => ({ requestAiText: vi.fn(async () => 'reply') }));

const FILE = resolve(__dirname, 'recorded.json');
const RECORDING = process.env.RECORD_REQUESTS === '1';
const MODES: ThinkingMode[] = ['off', 'precall', 'inline', 'staged'];

/** Each stored custom preset, by the prompts its user left blank. */
const CUSTOM: Record<string, string[]> = {
  'custom, no stat prompts': ['statPickPrompt', 'itemPickPrompt', 'statUpdatesPrompt'],
  'custom, no inventory or skill prompt': ['inventoryPrompt', 'skillUsesPrompt'],
  'custom, no action or effect message': ['actionListPrompt', 'effectsPrompt'],
};
const PRESETS = [...BUILTIN_PRESETS.map((preset) => preset.id), ...Object.keys(CUSTOM)];

/** The request types the spec names, each by how its case names read. */
const REQUIRED: Record<string, RegExp> = {
  'Stat Pick': / \| statPick$/,
  'Item Pick': / \| itemPick$/,
  'Stat Updates': / \| statUpdates$/,
  Inventory: / \| inventory$/,
  'Skill Updates': / \| skillUses$/,
  Clock: / \| timePassed$/,
  Weather: / \| weather$/,
  'Entity Move': / \| entityLocationAuto$/,
  Narration: / \| narration$/,
  Planning: / \| thinking$/,
  Director: / \| director$/,
  Character: / \| character$/,
  Storyboard: / \| storyboard$/,
  Diary: / \| diary$/,
  'item description': /^item description$/,
  'summary of a character': /^editor \| summary of a character$/,
  'summary of a place': /^editor \| summary of a place$/,
  'player description of a character': /^editor \| player description of a character$/,
  'player description of a place': /^editor \| player description of a place$/,
  'AI description of a character': /^editor \| AI description of a character$/,
  'AI description of a place': /^editor \| AI description of a place$/,
  'image tags of a character': /^editor \| image tags of a character$/,
  'image tags of a place': /^editor \| image tags of a place$/,
};

const wrapper = ({ children }: { children: ReactNode }) => <SettingsProvider>{children}</SettingsProvider>;

/** Today's values of the default preset, which a custom preset stored before the change holds whole. */
function currentValues(): Record<string, string> {
  localStorage.clear();
  const { result, unmount } = renderHook(() => useSettings(), { wrapper });
  const settings = result.current as unknown as Record<string, unknown>;
  const values = Object.fromEntries(PROMPT_TEXT_KEYS.flatMap((key) => {
    const value = settings[key];
    return typeof value === 'string' ? [[key, value]] : [];
  }));
  unmount();
  return values;
}

function turnCases(storedValues: Record<string, string>): Record<string, FlatRequest> {
  localStorage.clear();
  localStorage.setItem('FORMAMORPH_promptPresets', JSON.stringify({
    activeId: 'default',
    presets: Object.entries(CUSTOM).map(([id, blank]) => ({
      id, name: id, style: 'markdown', values: { ...storedValues, ...Object.fromEntries(blank.map((key) => [key, ''])) },
    })),
  }));
  const { result, unmount } = renderHook(() => useSettings(), { wrapper });
  const cases: Record<string, FlatRequest> = {};
  for (const preset of PRESETS) {
    act(() => result.current.selectPreset(preset));
    for (const mode of MODES) {
      act(() => result.current.setThinkingMode(mode));
      const settings: Settings = result.current;
      expect([settings.activePresetId, settings.thinkingMode]).toEqual([preset, mode]);
      for (const [name, variant] of Object.entries(VARIANTS)) {
        for (const [pass, request] of Object.entries(turnRequests(settings, variant))) {
          cases[`${preset} | ${mode} | ${name} | ${pass}`] = request;
        }
      }
    }
  }
  unmount();
  return cases;
}

/** The requests outside a turn, which no preset and no thinking mode changes. */
async function otherCases(): Promise<Record<string, FlatRequest>> {
  const cases: Record<string, FlatRequest> = {
    'item description': flatten(itemDescriptionPass.buildRequest(testInput({ prompts: PARITY_PROMPTS }), {
      ...emptyTurnMaterial({ action: '', effectiveAction: '', turnId: 'turn-1', baseCtx: {}, destinations: [] }),
      narration: 'Wren unrolls a stained map.', subject: { name: 'Tide Map' },
    })),
  };
  const snapshot = {} as AiSettingsSnapshot;
  const capture = async (name: string, send: () => Promise<unknown>) => {
    vi.mocked(requestAiText).mockClear();
    await send();
    const call = vi.mocked(requestAiText).mock.calls[0][1];
    cases[`editor | ${name}`] = flatten({
      type: call.requestType, systemPrompt: call.systemPrompt, messages: call.messages, maxTokens: call.maxTokensOverride,
    });
  };
  for (const [kind, noun, text] of [
    ['character', 'a character', 'A ferry keeper who hides what the tide brings.'],
    ['location', 'a place', 'A stone landing below the town stair.'],
  ] as const) {
    await capture(`summary of ${noun}`, () => summarizeDescription(text, { prompt: PROMPT_TEXT_DEFAULTS.descriptionSummaryPrompt, snapshot }));
    await capture(`player description of ${noun}`, () => bridgeDescription(text, 'playerDescription', kind, { prompt: PROMPT_TEXT_DEFAULTS.playerDescriptionPrompt, snapshot }));
    await capture(`AI description of ${noun}`, () => bridgeDescription(text, 'aiDescription', kind, { prompt: PROMPT_TEXT_DEFAULTS.aiDescriptionPrompt, snapshot }));
    await capture(`image tags of ${noun}`, () => buildImagePrompt({ description: text, kind }, { snapshot }));
  }
  return cases;
}

const recorded: Recording = existsSync(FILE)
  ? decode(JSON.parse(readFileSync(FILE, 'utf8')) as RecordingFile)
  : { storedValues: {}, cases: {} };
let built: Record<string, FlatRequest> = {};
let storedValues: Record<string, string> = {};

beforeAll(async () => {
  window.matchMedia = ((media: string) => ({
    matches: false, media, onchange: null, addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
  storedValues = Object.keys(recorded.storedValues).length ? recorded.storedValues : currentValues();
  built = { ...turnCases(storedValues), ...await otherCases() };
}, 120_000);

afterAll(() => { cleanup(); localStorage.clear(); });

it.runIf(RECORDING)('records the requests again', () => {
  const names = new Set([...Object.keys(recorded.cases), ...Object.keys(built)]);
  const changed = [...names].flatMap((name) => {
    if (!recorded.cases[name]) return [`added   ${name}`];
    if (!built[name]) return [`removed ${name}`];
    return firstDifference(recorded.cases[name], built[name]) ? [`changed ${name}`] : [];
  });
  writeFileSync(FILE, serialize(encode({ storedValues, cases: built })));
  process.stdout.write(`\n${changed.join('\n')}\n${changed.length} of ${names.size} cases changed, added or removed.\n`);
});

describe.skipIf(RECORDING)('the recorded requests', () => {
  it('still records every case the app builds, and builds every case it records', () => {
    expect(Object.keys(built).sort()).toEqual(Object.keys(recorded.cases).sort());
  });

  it.each(Object.entries(REQUIRED))('records a %s request', (_type, names) => {
    const found = Object.entries(recorded.cases).filter(([name]) => names.test(name));
    expect(found.some(([, request]) => Boolean(request.systemPrompt))).toBe(true);
  });

  it('matches every request, whole', () => {
    const differences = Object.entries(recorded.cases).flatMap(([name, request]) => {
      const difference = built[name] && firstDifference(request, built[name]);
      return difference ? [`${name}\n  ${difference}`] : [];
    });
    expect(differences.slice(0, 5).join('\n\n'), `${differences.length} requests differ`).toBe('');
  });
});
