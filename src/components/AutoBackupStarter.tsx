import { useEffect } from 'react';
import { useLibraryStore } from '@/contexts/LibraryStoreContext';
import { useSettings } from '@/contexts/SettingsContext';
import { getAutoBackup } from '@/lib/autoBackup/appAutoBackup';

/** Starts the launch's auto backup once the bundled worlds have loaded. Renders nothing. */
export function AutoBackupStarter() {
  const { libraryReady } = useLibraryStore();
  const { autoBackupsKept } = useSettings();
  // Only the first call counts: a later change of the count applies when Settings closes.
  useEffect(() => {
    if (libraryReady) void getAutoBackup()?.start(autoBackupsKept);
  }, [libraryReady, autoBackupsKept]);
  return null;
}
