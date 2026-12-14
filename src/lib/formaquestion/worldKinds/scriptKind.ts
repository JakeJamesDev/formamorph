import { scriptEntryKey } from '@/lib/worldScripts';
import { facts, fenced, lines } from './pageText';
import type { FocusPlaces, WorldKind } from './worldKind';

/** A script the world itself holds. A script an item owns is on its owner's page. */
export const scriptKind: WorldKind<FocusPlaces> = {
  name: 'Script',
  tabs: [],
  focus: { noun: 'world script', ledgers: [], tabs: { 'worldEditor.scripts': null } },
  pages: (page) => (page.world.scripts ?? []).map((script) => page.page('script', {
    id: script.id, name: script.name?.trim() || `World Script (${script.timing})`,
    body: lines(facts('World Script', `Timing: ${script.timing}`), fenced(script.code)),
  })),
  open: (id, editor) => {
    editor.showAdvanced();
    editor.select('scripts', scriptEntryKey({ kind: 'world' }, id));
  },
};
