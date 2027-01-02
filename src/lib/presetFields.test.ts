import { describe, it, expect } from 'vitest';
import type { PresetFieldTable } from './presetFields';

describe('the preset field table', () => {
  it('fails the typecheck when a field has no row', () => {
    const accept = (missing: Omit<PresetFieldTable, 'verbatim'>): PresetFieldTable =>
      // @ts-expect-error -- every preset field needs a row
      missing;
    expect(accept).toBeTypeOf('function');
  });
});
