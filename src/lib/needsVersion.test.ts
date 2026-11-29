import { describe, it, expect, vi, afterEach } from 'vitest';

const requestClientUpdate = vi.fn();
vi.mock('@/components/modals/UpdateRequiredDialog', () => ({ requestClientUpdate: (r: unknown) => requestClientUpdate(r) }));

import { NewerContentError, READABLE_FORMATS } from './contentFormat';
import { WORLD_FORMATS } from './worldFormat';
import { needsVersionText, offerContentUpdate, offerNewerContentUpdate } from './needsVersion';

afterEach(() => requestClientUpdate.mockClear());

describe('needsVersionText', () => {
  it('names the release when the format has one', () => {
    const known = WORLD_FORMATS.at(-1)!;
    expect(needsVersionText('world', known.format)).toBe(`Requires ${known.release}`);
  });

  it('says Update Required when no release is known', () => {
    expect(needsVersionText('world', READABLE_FORMATS.world + 1)).toBe('Update Required');
  });

  it('names the server release for a format past this app', () => {
    expect(needsVersionText('world', READABLE_FORMATS.world + 1, '3.10.0')).toBe('Requires 3.10.0');
  });
});

describe('offerContentUpdate', () => {
  it('hands the server release to the Update Required dialog', () => {
    offerContentUpdate('entity', READABLE_FORMATS.entity + 1, '3.10.0');
    expect(requestClientUpdate).toHaveBeenCalledWith({ feature: 'This entity', minVersion: '3.10.0' });
  });

  it('names a small kind as the player sees it', () => {
    offerContentUpdate('mascot', READABLE_FORMATS.mascot + 1);
    offerContentUpdate('prompt', READABLE_FORMATS.prompt + 1);
    expect(requestClientUpdate.mock.calls.map(([request]) => (request as { feature: string }).feature))
      .toEqual(['This mascot card', 'This prompt preset']);
  });
});

describe('offerNewerContentUpdate', () => {
  it('raises the update offer for a newer-content refusal, from a worker reply too', () => {
    const fromWorker = Object.assign(new Error('This world requires a Formamorph update.'), {
      name: 'NewerContentError', kind: 'world', format: READABLE_FORMATS.world + 1,
    });

    expect(offerNewerContentUpdate(new NewerContentError('world', READABLE_FORMATS.world + 1))).toBe(true);
    expect(offerNewerContentUpdate(fromWorker)).toBe(true);
    expect(requestClientUpdate).toHaveBeenCalledTimes(2);
    expect(requestClientUpdate).toHaveBeenCalledWith({ feature: 'This world', minVersion: '' });
  });

  it('names the release the refusal carries over the listing release', () => {
    offerNewerContentUpdate(new NewerContentError('mascot', READABLE_FORMATS.mascot + 1, '3.12.0'), '3.11.0');
    expect(requestClientUpdate).toHaveBeenCalledWith({ feature: 'This mascot card', minVersion: '3.12.0' });
  });

  it('leaves every other failure to its caller', () => {
    expect(offerNewerContentUpdate(new Error('Server said no'))).toBe(false);
    expect(offerNewerContentUpdate(undefined)).toBe(false);
    expect(requestClientUpdate).not.toHaveBeenCalled();
  });
});
