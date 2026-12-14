import type { Script } from '@/types';
import { rowText, type RowTable } from './fieldTable';
import type { PageContext } from './pageContext';
import { fenced } from './pageText';
import { skip } from './skips';

const SCRIPT_FIELDS: RowTable<Script> = {
  id: skip('An id'),
  name: (script) => `**Script${script.name?.trim() ? ` ${script.name.trim()}` : ''} (${script.timing}):**`,
  timing: { in: 'name' },
  code: (script) => fenced(script.code),
  order: skip('Its place among the scripts of every owner, which no single page holds'),
};

/** The scripts an item owns, each as its name, its timing and its code. */
export const scriptsText = (scripts: readonly Script[] | undefined, page: PageContext): string | undefined =>
  scripts?.map((script) => rowText(SCRIPT_FIELDS, script, page, '\n')).join('\n\n');
