import { memo, useEffect, useRef } from 'react';
import { i18n } from '@/i18n/instance';
import { useEditorView, useEditorViewSetter, useEditorViewStore } from '@/contexts/editorViewStore';
import { registerScriptInsert, reportScriptInsert } from '@/lib/formaquestion/scriptInsert';
import { homeViewOf, listedScriptEntries, useAddScript, useReadScriptTreeWorld } from '@/managers/useWorldScriptsAdapter';
import { useSelectTab } from '../useSelectTab';

/**
 * The Scripts work that does not wait for the list: the view that follows a selection made elsewhere, and the
 * help window's Insert while the tab shows. Always mounted.
 */
export function ScriptsRunBody() {
  const store = useEditorViewStore();
  const selectedId = useEditorView('selection:scripts');
  const add = useAddScript(useSelectTab('scripts'), useEditorViewSetter('scriptFocus'));
  const readTreeWorld = useReadScriptTreeWorld();
  // Read at run time, so neither effect runs again on each keystroke.
  const latest = useRef({ add, readTreeWorld });
  latest.current = { add, readTreeWorld };

  // A selection made elsewhere (Find All Uses, search, Insert) opens the view that lists the row as its own.
  // Owners lists every script, so it keeps any.
  useEffect(() => {
    if (store.get('scriptShown') === selectedId) return;
    store.set('scriptShown', selectedId);
    if (selectedId === null) return;
    const entry = listedScriptEntries(latest.current.readTreeWorld()).find((each) => each.key === selectedId);
    const own = homeViewOf(selectedId, entry);
    const view = store.get('scriptsView');
    if (own && own !== view && !(view === 'owners' && entry)) store.set('scriptsView', own);
  }, [selectedId, store]);

  const active = useEditorView('activeTab') === 'scripts';
  useEffect(() => {
    if (!active) return;
    return registerScriptInsert({
      homeName: i18n.t(($) => $.editor.useWorldScriptsAdapter.worldScripts),
      insert: (timing, code) => {
        latest.current.add({ kind: 'world' }, timing, '', code);
        reportScriptInsert('written');
      },
    });
  }, [active]);
  return null;
}
export const ScriptsRun = memo(ScriptsRunBody);
