import { describe, it, expect, vi, afterEach } from 'vitest';

const requestClientUpdate = vi.fn();
vi.mock('@/components/modals/UpdateRequiredDialog', () => ({ requestClientUpdate: (r: unknown) => requestClientUpdate(r) }));

import { NewerContentError, READABLE_FORMATS } from './contentFormat';
import { WORLD_FORMATS } from './worldFormat';
import { needsVersionText, offerNewerContentUpdate } from './needsVersion';

afterEach(() => requestClientUpdate.mockClear());

describe('needsVersionText', () => {
  it('names the release when the format has one', () => {
    const known = WORLD_FORMATS.at(-1)!;
    expect(needsVersionText('world', known.format)).toBe(`Needs ${known.release}`);
  });

  it('says a newer Formamorph when no release is known', () => {
    expect(needsVersionText('world', READABLE_FORMATS.world + 1)).toBe('Needs a newer Formamorph');
  });
});

describe('offerNewerContentUpdate', () => {
  it('raises the update offer for a newer-content refusal, from a worker reply too', () => {
    const fromWorker = Object.assign(new Error('This world needs a newer Formamorph.'), {
      name: 'NewerContentError', kind: 'world', format: READABLE_FORMATS.world + 1,
    });

    expect(offerNewerContentUpdate(new NewerContentError('world', READABLE_FORMATS.world + 1))).toBe(true);
    expect(offerNewerContentUpdate(fromWorker)).toBe(true);
    expect(requestClientUpdate).toHaveBeenCalledTimes(2);
    expect(requestClientUpdate).toHaveBeenCalledWith({ feature: 'This world', minVersion: '' });
  });

  it('leaves every other failure to its caller', () => {
    expect(offerNewerContentUpdate(new Error('Server said no'))).toBe(false);
    expect(offerNewerContentUpdate(undefined)).toBe(false);
    expect(requestClientUpdate).not.toHaveBeenCalled();
  });
});
