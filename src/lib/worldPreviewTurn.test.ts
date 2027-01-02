import { describe, expect, it } from 'vitest';
import { authoredChipScene, type AuthoredWorld } from './chipValues/authoredScene';
import { encodePlaceholderToken, resolvePlaceholders } from './placeholders';
import { readValue } from './promptValues';
import { skillStatRows } from './skillPass';
import { worldPreviewTurn, type PreviewWorld } from './worldPreviewTurn';

const stat = (id: string, name: string) => ({ id, name, type: 'number', value: 50, min: 0, max: 100 });
const entity = (id: string, name: string, location: string, stats: ReturnType<typeof stat>[]) =>
  ({ id, name, playerDescription: '', locations: [location], stats });
const skill = (id: string, name: string, statId: string) => ({
  id, name, description: '', target: 'self', rows: [{ id: `${id}-row`, kind: 'stat', statId, facet: 'value', amount: 5 }],
});

const site = { id: 'p1', name: 'Site', values: [{ id: 'v1', text: 'Harbor' }] };
const siteToken = encodePlaceholderToken({ id: 'p1', mode: 'world', placementId: 'in-stat' });

// Each cast stands for the fields that the preview does not read.
const world = (over: Record<string, unknown>) => ({
  worldOverview: { name: 'Sedge Landing' },
  stats: [],
  locations: [{ id: 'harbor', name: 'Harbor Steps', isStarting: true }, { id: 'fen', name: 'Far Fen' }],
  entities: [],
  traits: [],
  placeholders: [site],
  ...over,
} as unknown as PreviewWorld);

const turnOf = (over: Record<string, unknown>) => {
  const built = world(over);
  const resolve = (text: string) => resolvePlaceholders(text, { placeholders: [site], rolls: {} });
  return worldPreviewTurn(built, authoredChipScene(built as AuthoredWorld, { resolve }));
};
const statsChip = (turn: ReturnType<typeof turnOf>) => readValue(turn.statRequest.context, '<STATS DESCRIPTION>') ?? '';

describe('a world’s preview turn', () => {
  it('names a Skill’s stat in the Skill rows when its owner is away from the opening', () => {
    const turn = turnOf({
      stats: [stat('warmth', 'Warmth')],
      entities: [entity('far', 'Old Reed', 'fen', [stat('bloom', 'Bloom')])],
      skills: [skill('tend', 'Tend', 'bloom')],
    });
    expect(turn.statRequest.targets.map((target) => target.plainName)).not.toContain('Bloom');
    expect(skillStatRows(turn.skillStats, turn.skillRowStats!)).toContain('Bloom');
  });

  it('asks for a global stat by its resolved name', () => {
    const turn = turnOf({ stats: [stat('tide', `${siteToken} Tide`)] });
    expect(turn.statRequest.targets.map((target) => target.plainName)).toEqual(['Harbor Tide']);
    expect(statsChip(turn)).toContain('Harbor Tide');
  });

  it('leaves a currency’s stat out of the Stats chip, as the request does', () => {
    const turn = turnOf({
      stats: [stat('warmth', 'Warmth'), stat('purse', 'Purse')],
      currencies: [{ id: 'coin', name: 'Coin', backing: { kind: 'stat', statId: 'purse' } }],
    });
    expect(turn.statRequest.targets.map((target) => target.plainName)).toEqual(['Warmth']);
    expect(statsChip(turn)).toContain('Warmth');
    expect(statsChip(turn)).not.toContain('Purse');
  });

  it('asks about the stats of a character who is at the opening', () => {
    const turn = turnOf({ entities: [entity('near', 'Odd Wick', 'harbor', [stat('oil', 'Oil')])] });
    expect(turn.statRequest.targets.map((target) => [target.ownerKey, target.plainName])).toEqual([['Odd Wick', 'Oil']]);
    expect(turn.present.map(({ entity: who }) => who.name)).toEqual(['Odd Wick']);
    expect(turn.present[0].stats).toContain('Oil');
  });
});
