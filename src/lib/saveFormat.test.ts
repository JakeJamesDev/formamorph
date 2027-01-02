import { describe, expect, it } from 'vitest';
import fixtures from './__fixtures__/save-formats.json';
import legacySave from './__fixtures__/legacy-save-1.2.1.json';
import { SAVE_FORMAT, SAVE_FORMATS, detectSaveFormat } from './saveFormat';
import { WORLD_FORMATS } from './worldFormat';
import { READABLE_FORMATS, gateContent, stampContent } from './contentFormat';

const { cases } = fixtures as { cases: Array<{ format: number; signal: string; save: Record<string, unknown> }> };

describe('the save detector', () => {
  it.each(cases.map((c) => [c.format, c.signal, c.save] as const))('detects format %i from its %s', (format, _signal, save) => {
    expect(detectSaveFormat(save)).toBe(format);
  });

  it('has a fixture for every format, and for every save-only signal', () => {
    const formats = new Set(cases.map((c) => c.format));
    expect(SAVE_FORMATS.map((entry) => entry.format).filter((f) => !formats.has(f))).toEqual([]);
    const covered = new Set(cases.map((c) => `${c.format}:${c.signal}`));
    const missing = SAVE_FORMATS.flatMap((entry) => entry.signals.map((s) => `${entry.format}:${s.name}`)).filter((key) => !covered.has(key));
    expect(missing).toEqual([]);
  });

  it('numbers its formats 1 up with no gap, one per release, and has a format for every world release', () => {
    expect(SAVE_FORMATS.map((entry) => entry.format)).toEqual(Array.from({ length: SAVE_FORMAT }, (_, i) => i + 1));
    const releases = SAVE_FORMATS.map((entry) => entry.release);
    expect(new Set(releases).size).toBe(releases.length);
    expect(WORLD_FORMATS.map((entry) => entry.release).filter((r) => !releases.includes(r))).toEqual([]);
  });

  it('reads a save with no signal, and anything not a save, as format 1', () => {
    expect(detectSaveFormat({ version: '3.2.3', currentState: { playerStats: [] }, stateHistory: [] })).toBe(1);
    expect(detectSaveFormat(null)).toBe(1);
    expect(detectSaveFormat([])).toBe(1);
  });

  it('reads a released 1.2.1 save as format 1', () => {
    expect(detectSaveFormat(legacySave)).toBe(1);
  });

  it('reads a value that the turns share once, however many turns hold it', () => {
    let reads = 0;
    const entry = Object.defineProperty({}, 'text', { enumerable: true, get: () => { reads++; return 'Rain starts.'; } });
    const states = Array.from({ length: 50 }, () => ({ logEntries: [entry] }));
    detectSaveFormat({ currentState: states[0], stateHistory: states });
    expect(reads).toBe(1);
  });

  it('reads world shapes in every snapshot, not only the current one', () => {
    const layered = { id: 'e', name: 'E', images: [{ layered: { mediaId: 'm' } }] };
    const save = { currentState: {}, stateHistory: [{ discoveredEntities: [{ entity: layered }] }] };
    expect(detectSaveFormat(save)).toBe(SAVE_FORMATS.find((entry) => entry.release === '3.9.0')!.format);
  });
});

describe('the save gate', () => {
  it('refuses a stamped save above this app\'s format and reads one at it', () => {
    expect(gateContent('save', { format: READABLE_FORMATS.save + 1 }).readable).toBe(false);
    expect(gateContent('save', { format: READABLE_FORMATS.save }).readable).toBe(true);
  });

  it('stamps the format the save\'s shape needs, not this app\'s highest', () => {
    const stamped = stampContent('save', { version: '3.9.0', name: 'S', currentState: {}, stateHistory: [] });
    expect(stamped).toMatchObject({ formamorphKind: 'save', format: 1 });
    expect('version' in stamped).toBe(false);
  });
});
