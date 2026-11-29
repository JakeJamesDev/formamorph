import { describe, expect, it } from 'vitest';
import { APP_VERSION, migrateWorld } from './version';
import { NewerContentError, READABLE_FORMATS, assertReadable, formatRelease, gateContent, stampContent } from './contentFormat';

const plainWorld = { worldOverview: { name: 'W' }, stats: [], entities: [] };
const layeredWorld = { worldOverview: { name: 'W', mediaList: { m: { id: 'm', name: 'M', kind: 'layered', layers: [] } } } };

describe('the gate', () => {
  it('reads a stamped world at or below its format', () => {
    expect(gateContent('world', { ...plainWorld, format: READABLE_FORMATS.world })).toEqual({ readable: true, format: READABLE_FORMATS.world });
  });

  it('refuses a stamped world above its format, whatever its shape', () => {
    expect(gateContent('world', { ...plainWorld, format: READABLE_FORMATS.world + 1 })).toEqual({ readable: false, format: READABLE_FORMATS.world + 1 });
  });

  it('trusts the stamp over the shape', () => {
    expect(gateContent('world', { ...layeredWorld, format: 2 }).format).toBe(2);
  });

  it('detects an unstamped world, old or new', () => {
    expect(gateContent('world', plainWorld)).toEqual({ readable: true, format: 1 });
    expect(gateContent('world', layeredWorld)).toEqual({ readable: true, format: 14 });
  });

  it('detects a world whose stamp is not a whole number of at least 1', () => {
    for (const format of [0, -3, 2.5, '99', null]) expect(gateContent('world', { ...layeredWorld, format }).format).toBe(14);
  });

  it('throws a written refusal for content it cannot read', () => {
    const newer = { ...plainWorld, format: READABLE_FORMATS.world + 1 };
    expect(() => assertReadable('world', newer)).toThrow(NewerContentError);
    expect(() => assertReadable('world', newer)).toThrow('This world requires a Formamorph update.');
    expect(assertReadable('world', plainWorld)).toBe(plainWorld);
  });

  it('names the first release of a known format, and none past this app', () => {
    expect(formatRelease('world', 13)).toBe('3.8.0');
    expect(formatRelease('world', READABLE_FORMATS.world + 1)).toBeUndefined();
  });
});

describe('the stamp', () => {
  it('writes the three fields first and drops the stored version', () => {
    const stamped = stampContent('world', { ...layeredWorld, version: '3.9.0', format: 99, formamorphKind: 'save' });
    expect(Object.keys(stamped).slice(0, 3)).toEqual(['formamorphKind', 'format', 'appVersion']);
    expect(stamped).toMatchObject({ formamorphKind: 'world', format: 14, appVersion: APP_VERSION });
    expect(stamped).not.toHaveProperty('version');
  });

  it('reads back into the stored shape, with the app version as version and no stamp', () => {
    const read = migrateWorld(stampContent('world', { ...plainWorld, version: '3.9.0' }));
    expect(read.version).toBe(APP_VERSION);
    expect(read).not.toHaveProperty('format');
    expect(read).not.toHaveProperty('formamorphKind');
    expect(read).not.toHaveProperty('appVersion');
  });

  it('imports a released file with only a version, and drops its kind', () => {
    const read = migrateWorld({ ...plainWorld, formamorphKind: 'world', version: '3.7.0' });
    expect(read.version).toBe(APP_VERSION);
    expect(read).not.toHaveProperty('formamorphKind');
  });
});
