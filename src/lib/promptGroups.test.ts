import { describe, it, expect } from 'vitest';
import { PROMPT_GROUPS, visibleGroups, allGroupedTabs, PROMPT_DESCRIPTIONS, PROMPT_TAB_REQUESTS, isPromptTab } from './promptGroups';
import { computePromptTabAvailability } from './promptTabAvailability';
import { sentenceShapeViolation } from '@/test/copyShape';

const everyFeature = {
  choicesEnabled: true, statUpdatesEnabled: true, locationChangeEnabled: true, entityMovement: true,
  memoryDigests: true, characterDiaries: true, describeCharacters: true, aiClock: true, sceneImages: true,
};

/**
 * Every prompt that can exist in any configuration. No single Thinking mode reaches them all — `precall`
 * has Planning, `staged` has Director/Character/Storyboard — so the full set is the union across modes.
 */
const allOn = (['off', 'inline', 'precall', 'staged'] as const).reduce<Record<string, boolean>>(
  (acc, thinkingMode) => {
    const avail = computePromptTabAvailability({ ...everyFeature, thinkingMode });
    for (const [tab, ok] of Object.entries(avail)) if (ok) acc[tab] = true;
    return acc;
  },
  {},
);

/** A single realistic configuration, for the cases about hiding rather than coverage. */
const staged = computePromptTabAvailability({ ...everyFeature, thinkingMode: 'staged' });

describe('PROMPT_GROUPS', () => {
  it('groups every prompt the panel can show, and invents none', () => {
    // The drift guard: a prompt added to the panel but not to a group would be unreachable from the rail,
    // and a group naming a prompt that does not exist would render a dead entry.
    const groupable = Object.keys(allOn).filter((t) => allOn[t]);
    const grouped = allGroupedTabs();
    expect([...grouped].sort()).toEqual([...groupable].sort());
  });

  it('lists each prompt exactly once', () => {
    const grouped = allGroupedTabs();
    expect(grouped.length).toBe(new Set(grouped).size);
  });

  it('opens on Narration, the prompt that carries the story', () => {
    expect(PROMPT_GROUPS[0].tabs[0]).toBe('narration');
  });
});

describe('PROMPT_TAB_REQUESTS', () => {
  it('names a request type for every grouped tab, so no tab tunes another prompt', () => {
    const unmapped = allGroupedTabs().filter((t) => !isPromptTab(t));
    expect(unmapped).toEqual([]);
  });

  it('names a distinct request type per tab, so a jump from a request has one tab to land on', () => {
    const types = Object.values(PROMPT_TAB_REQUESTS);
    expect(types.length).toBe(new Set(types).size);
  });
});

describe('visibleGroups', () => {
  it('drops prompts whose feature is off', () => {
    const groups = visibleGroups({ ...staged, summary: false, diary: false });
    expect(groups.flatMap((g) => g.tabs)).not.toContain('summary');
    expect(groups.flatMap((g) => g.tabs)).not.toContain('diary');
  });

  it('drops a group left with nothing rather than heading an empty list', () => {
    const groups = visibleGroups({ ...staged, scenetags: false });
    expect(groups.map((g) => g.label)).not.toContain('Images');
  });

  it('keeps every group when everything is on', () => {
    expect(visibleGroups(staged).map((g) => g.label)).toEqual(['Story', 'Movement', 'Trackers', 'Memory', 'Images']);
  });

  it('keeps the prompts that move someone together, in the order they run', () => {
    expect(visibleGroups(staged)[1].tabs).toEqual(['location', 'movecheck', 'narratedmove', 'entitylocation']);
  });

  it('survives an availability map that knows nothing', () => {
    expect(visibleGroups({})).toEqual([]);
  });
});

describe('PROMPT_DESCRIPTIONS', () => {
  it('describes every prompt, so none reaches the panel unexplained', () => {
    const undescribed = allGroupedTabs().filter((t) => !PROMPT_DESCRIPTIONS[t]?.trim());
    expect(undescribed).toEqual([]);
  });

  it('describes nothing that is not a prompt', () => {
    expect(Object.keys(PROMPT_DESCRIPTIONS).sort()).toEqual([...allGroupedTabs()].sort());
  });

  it('stays to a single line the reader will actually read', () => {
    for (const [tab, text] of Object.entries(PROMPT_DESCRIPTIONS)) {
      expect(text.length, tab).toBeLessThanOrEqual(140);
      expect(text, tab).not.toContain(String.fromCharCode(10));
    }
  });

  it('drops the period on a one-sentence description and keeps it on a longer one', () => {
    // The same period rule the settings copy follows: the line heads an editor the way a caption heads a
    // control, so a lone sentence carries no period.
    const bad = Object.entries(PROMPT_DESCRIPTIONS).flatMap(([tab, text]) => {
      const why = sentenceShapeViolation(text);
      return why ? [`${tab}: ${text} (${why})`] : [];
    });
    expect(bad).toEqual([]);
  });

  it('drops the "only used when X is on" caveat', () => {
    // A prompt whose feature is off never reaches the list, so the clause was only ever shown on
    // prompts it was untrue of.
    for (const [tab, text] of Object.entries(PROMPT_DESCRIPTIONS)) {
      expect(text.toLowerCase(), tab).not.toContain('only used when');
    }
  });
});
