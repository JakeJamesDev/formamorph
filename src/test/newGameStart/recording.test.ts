import { describe, expect, it } from 'vitest';
import { emptyGameView } from '@/lib/gameViewState';
import { emptyPlaythrough } from '@/lib/playthroughState';
import { compareSides, recordingText, renumberIds, viewValuesOf, type NewGameRecording } from './recording';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

describe('renumberIds', () => {
  it('names ids by first appearance, in values and in keys, whatever order the plain keys were built in', () => {
    const one = renumberIds({ a: [{ id: A }], b: { [B]: `${A}:warm` } });
    const other = renumberIds({ b: { [A]: `${B}:warm` }, a: [{ id: B }] });
    expect(one).toEqual({ a: [{ id: 'id-1' }], b: { 'id-2': 'id-1:warm' } });
    expect(recordingText(one as never)).toBe(recordingText(other as never));
  });
});

describe('compareSides and the provider writes', () => {
  const focus = (id: string) => ({ id, name: id, type: 'number' as const, description: '', min: 0, max: 1, value: 0, regen: 0, descriptors: [] });
  const leaves = (stats: string[]): NewGameRecording => ({
    store: {
      ...emptyPlaythrough(), personaRef: { source: 'library', entityId: 'mira' },
      entityStats: { mira: stats.map(focus) }, entityStatBaseline: { mira: [focus('early')] }, runtimeCharacterIds: ['odette'],
    },
    view: viewValuesOf(emptyGameView()),
    send: null,
  });
  const stored = recordingText(leaves(['early', 'late']));

  it('lets only an unmounted run lack a library persona stat that landed late', () => {
    const unmounted = compareSides(leaves(['early']), stored, 'unmounted');
    expect(unmounted.actual).toEqual(unmounted.expected);
    const mounted = compareSides(leaves(['early']), stored, 'mounted');
    expect(mounted.actual).not.toEqual(mounted.expected);
  });

  it('holds an unmounted run to a persona stat the start gave', () => {
    const { actual, expected } = compareSides(leaves([]), stored, 'unmounted');
    expect(actual).not.toEqual(expected);
  });

  it('holds an unmounted run to the runtime character list', () => {
    const run = leaves(['early', 'late']);
    const { actual, expected } = compareSides({ ...run, store: { ...run.store, runtimeCharacterIds: [] } }, stored, 'unmounted');
    expect(actual).not.toEqual(expected);
  });
});
