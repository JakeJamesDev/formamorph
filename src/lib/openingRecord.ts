import type { OpeningBefore, OpeningRecord, OpeningSetup } from '@/types';

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const isTextList = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string');

const isOpeningSetup = (value: unknown): value is OpeningSetup => isObject(value)
  && isTextList(value.traits) && isObject(value.ownedTraits) && Object.values(value.ownedTraits).every(isTextList) && isObject(value.options)
  && isTextList(value.mintedIds) && typeof value.startLogLines === 'number';

const isOpeningBefore = (value: unknown): value is OpeningBefore => isObject(value)
  && isObject(value.state) && Array.isArray(value.state.globalStats) && Array.isArray(value.state.globalTraits)
  && (value.persona === null || isObject(value.persona));

/** The parts of a saved opening record that have their shape. */
export function readOpeningRecord(value: unknown): OpeningRecord {
  if (!isObject(value)) return {};
  const { setup, before } = value;
  return { ...(isOpeningSetup(setup) && { setup }), ...(isOpeningBefore(before) && { before }) };
}
