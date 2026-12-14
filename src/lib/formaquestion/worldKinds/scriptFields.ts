import type { Script } from '@/types';
import { block, fact, rowText, UNTABBED, type PlainTable, type RowTable } from './fieldTable';
import type { PageContext } from './pageContext';
import { fenced } from './pageText';
import { skip } from './skips';

const SCRIPT_FIELDS: RowTable<Script> = {
  id: skip('An id'),
  name: (script) => `**Script${script.name?.trim() ? ` ${script.name.trim()}` : ''} (${script.timing}):**`,
  timing: { in: 'name' },
  code: (script) => fenced(script.code),
  order: skip('Script run order is out of scope'),
};

/** The scripts an item owns, each as its name, its timing and its code. */
export const scriptsText = (scripts: readonly Script[] | undefined, page: PageContext): string | undefined =>
  scripts?.map((script) => rowText(SCRIPT_FIELDS, script, page, '\n')).join('\n\n');

/** A script the world itself holds, on a page of its own. */
export const WORLD_SCRIPT_FIELDS: PlainTable<Script> = {
  fields: {
    id: skip('An id'),
    name: 'title',
    timing: fact(UNTABBED, 'Timing', (script) => script.timing),
    code: block(UNTABBED, (script) => fenced(script.code)),
    order: skip('Script run order is out of scope'),
  },
};
