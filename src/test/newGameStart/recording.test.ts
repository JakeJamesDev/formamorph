import { describe, expect, it } from 'vitest';
import { recordingText, renumberIds } from './recording';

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
