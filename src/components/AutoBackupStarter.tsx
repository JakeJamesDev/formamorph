import { useEffect, useRef } from 'react';
import { useLibraryStore } from '@/contexts/LibraryStoreContext';
import { useSettings } from '@/contexts/SettingsContext';
import { getAutoBackup } from '@/lib/autoBackup/appAutoBackup';
import { onLibraryWrite } from '@/lib/libraryWriteSignal';

/** Starts the launch's auto backup once the bundled worlds have loaded, and passes library writes on to it. Renders nothing. */
export function AutoBackupStarter() {
  const { libraryReady } = useLibraryStore();
  const { autoBackupsKept } = useSettings();
  const kept = useRef(autoBackupsKept);
  useEffect(() => { kept.current = autoBackupsKept; }, [autoBackupsKept]);
  // Only the first call counts: a later change of the count applies when Settings closes.
  useEffect(() => {
    if (libraryReady) void getAutoBackup()?.start(autoBackupsKept);
  }, [libraryReady, autoBackupsKept]);
  useEffect(() => onLibraryWrite(() => getAutoBackup()?.libraryWritten(kept.current)), []);
  return null;
}
