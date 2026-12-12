import { describe, expect, it } from 'vitest';
import type { ChipScene } from '../chipValues/chipScene';
import { offerRecords } from './offeredRecords';
import { planRecords } from './planRecords';
import { lore, testScene } from './testScene';

function offer({ action = 'I wait.', narration = '', skip = [] as string[], entries = lore, scene = {} as Partial<ChipScene> } = {}) {
  const at = testScene(scene);
  return offerRecords(at, planRecords(at, entries, narration), action, new Set(skip)).map((r) => r.id);
}
const [, , ...farPlaces] = testScene().locations;

describe('offerRecords', () => {
  it('offers the two records with the most links', () => {
    // Dunn is Wren's brother and stands in the Yard; the Ale's text names the Tavern.
    expect(offer()).toEqual(['dunn', 'ale']);
  });

  it('ranks a record with two links over one with a single stronger link', () => {
    const kin = { id: 'kin', name: 'Edda', locations: ['mill'], relationships: [{ targetId: 'wren', label: 'aunt' }], aiDescription: 'She mends nets.' };
    const carter = { id: 'carter', name: 'Tobin', locations: ['yard'], aiDescription: 'He carts kegs to The Tavern.' };
    expect(offer({ scene: { entities: [...testScene().entities, kin, carter] }, skip: ['dunn'] })).toEqual(['carter', 'kin']);
  });

  it('skips the records offered lately', () => {
    expect(offer({ skip: ['dunn'] })).toEqual(['ale', 'town']);
  });

  it('leaves out a record the story used, the action names, or narration already holds in full', () => {
    expect(offer({ narration: 'Dunn limps past.' })).not.toContain('dunn');
    expect(offer({ action: 'I ask about Dunn.' })).not.toContain('dunn');
    expect(offer({ scene: { lore: [lore[0]] } })).not.toContain('ale');
    expect(offer({ scene: { presentIds: ['wren', 'dunn'] } })).not.toContain('dunn');
  });

  it('never offers lore that is turned off', () => {
    expect(offer({ skip: ['dunn', 'ale', 'town', 'yard'] })).toEqual([]);
  });

  it('ranks an away character last, whatever links it', () => {
    const away = { id: 'nan', name: 'Nan', relationships: [{ targetId: 'wren', label: 'mother' }], aiDescription: 'She left The Tavern to Wren.' };
    const scene = { entities: [...testScene().entities, away] };
    expect(offer({ scene })).toEqual(['dunn', 'ale']);
    expect(offer({ scene, skip: ['dunn', 'ale', 'town'] })).toEqual(['yard', 'nan']);
  });

  it('offers one when one is linked and none when none is', () => {
    const alone = { locations: [testScene().locations[1], ...farPlaces.slice(1)], entities: [], presentIds: [], inSceneIds: [] };
    expect(offer({ scene: alone })).toEqual(['ale']);
    expect(offer({ scene: alone, entries: [] })).toEqual([]);
  });
});
