import { memo, useEffect } from 'react';
import { useSurfaceTab } from '@/components/ui/surface';
import { useEditorView } from '@/contexts/editorViewStore';
import { editorPrefs, writePref } from '@/lib/editorViewPrefs';
import { terminateWorker as terminateJsonWorker } from '@/lib/jsonFileWorkerUtils';

/** The editor's always-mounted effects that belong to no one tab. None of these draws. */

/** The editor's part of the Surface. Mount it before the panels, which report their own tabs over it. */
export function SurfaceRunBody() {
  const activeTab = useEditorView('activeTab');
  const locationView = useEditorView('locationView');
  useSurfaceTab('worldEditor', activeTab);
  useSurfaceTab('worldEditorLocations', activeTab === 'locations' ? locationView : null);
  return null;
}
export const SurfaceRun = memo(SurfaceRunBody);

/** Writes the view values the device keeps, whichever part changed them. */
export function ViewPrefsRunBody() {
  const grouping = useEditorView('mediaGrouping');
  const largestFirst = useEditorView('mediaLargestFirst');
  const scriptsView = useEditorView('scriptsView');
  useEffect(() => writePref(editorPrefs.mediaGrouping, grouping), [grouping]);
  useEffect(() => writePref(editorPrefs.mediaLargestFirst, largestFirst), [largestFirst]);
  useEffect(() => writePref(editorPrefs.scriptsView, scriptsView), [scriptsView]);
  return null;
}
export const ViewPrefsRun = memo(ViewPrefsRunBody);

/** Drops the import/export JSON worker when the editor closes; it idles outside those two actions. */
export function JsonWorkerRunBody() {
  useEffect(() => () => terminateJsonWorker(), []);
  return null;
}
export const JsonWorkerRun = memo(JsonWorkerRunBody);
