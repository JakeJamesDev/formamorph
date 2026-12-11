import { describe, expect, it } from 'vitest';
import { CASES, caseRequest } from './presenceCases';
import { LAYOUT_H_PRE } from './presenceLayout';

describe('the shipped roster chip', () => {
  it.each(CASES.map((c) => [c.id, c] as const))('renders probe H for %s', (_, c) => {
    const shipped = caseRequest(c, 'layout-h').system;
    expect(shipped).toContain(`## Entities\n${LAYOUT_H_PRE}\n\n`);
    expect(shipped).toBe(caseRequest(c, 'layout-h', { referenceH: true }).system);
  });
});
