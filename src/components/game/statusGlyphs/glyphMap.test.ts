import { describe, expect, it } from 'vitest';
import type { AIRequestType, LiveRequestType } from '@/types';
import { BACKGROUND_PASS_STATUS, TOOL_GLYPH, requestLabel, requestStatus } from './glyphMap';

// The spec's glyph map, and each request under its prompt's visible name, written out by hand.
const SPEC: Record<LiveRequestType, [label: string, glyph: string]> = {
  thinking: ['Generating Planning…', 'compass'],
  director: ['Generating Director…', 'masks'],
  character: ['Generating Character…', 'masks'],
  discoverEntity: ['Generating Discover Entity…', 'masks'],
  narration: ['Generating Narration…', 'quill'],
  choices: ['Generating Choices…', 'split'],
  statPick: ['Generating Stat Pick…', 'chartColumnIncreasing'],
  statUpdates: ['Generating Stat Updates…', 'chartColumnIncreasing'],
  summary: ['Generating Summaries…', 'bookOpen'],
  diary: ['Generating Diary…', 'bookOpen'],
  storyboard: ['Generating Storyboard…', 'scroll'],
  locationChange: ['Generating Player Move: Action…', 'mapPin'],
  moveCheck: ['Generating Player Move: Check…', 'mapPin'],
  narratedMove: ['Generating Player Move: Narration…', 'mapPin'],
  entityLocation: ['Generating Entity Move…', 'mapPin'],
  timePassed: ['Generating Clock…', 'hourglass'],
  openingTime: ['Generating Opening…', 'hourglass'],
  weather: ['Generating Weather…', 'sparkles'],
  sceneTags: ['Generating Scene Tags…', 'sparkles'],
  itemPick: ['Generating Item Pick…', 'sparkles'],
  inventory: ['Generating Inventory Updates…', 'sparkles'],
  itemDescription: ['Generating Item Descriptions…', 'sparkles'],
  skillUses: ['Generating Skill Updates…', 'sparkles'],
  descriptionSummary: ['Generating Response…', 'sparkles'],
  playerDescription: ['Generating Response…', 'sparkles'],
  aiDescription: ['Generating Response…', 'sparkles'],
  imageTags: ['Generating Response…', 'sparkles'],
  help: ['Generating Response…', 'sparkles'],
};

describe('requestStatus', () => {
  it.each(Object.entries(SPEC))('shows %s as %j', (type, [label, glyph]) => {
    const status = requestStatus(type as AIRequestType);
    expect([requestLabel(status), status.glyph]).toEqual([label, glyph]);
  });

  it('shows the retired Milestone request as a plain response', () => {
    const status = requestStatus('milestoneSelect');
    expect([requestLabel(status), status.glyph]).toEqual(['Generating Response…', 'sparkles']);
  });

  it('shows "Generating Response…" with sparkles for a request with no type', () => {
    const status = requestStatus(null);
    expect([requestLabel(status), status.glyph]).toEqual(['Generating Response…', 'sparkles']);
  });

  it('shows the hammer for a Tool round', () => {
    expect(TOOL_GLYPH).toBe('hammer');
  });
});

describe('BACKGROUND_PASS_STATUS', () => {
  it.each([
    ['digest', 'Summarizing turn…', 'bookOpen'],
    ['diary', 'Writing diary…', 'bookOpen'],
    ['discover', 'Describing character…', 'masks'],
    ['describeItem', 'Describing item…', 'sparkles'],
  ] as const)('shows %s as %s with %s', (kind, label, glyph) => {
    expect(BACKGROUND_PASS_STATUS[kind]).toEqual({ label, glyph });
  });
});
