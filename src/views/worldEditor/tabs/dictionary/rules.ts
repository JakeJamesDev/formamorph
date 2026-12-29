import { holdsDictionaryItem } from '@/managers/useWorldDictionaryAdapter';
import { worldRules } from '../rules';

/** A book or one of its entries. */
export const holdsDictionary = (id: string, { dictionaries }: { dictionaries?: Parameters<typeof holdsDictionaryItem>[0] }) =>
  holdsDictionaryItem(dictionaries ?? [], id);

export const dictionaryRules = worldRules(holdsDictionary);
