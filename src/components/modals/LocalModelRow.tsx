import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Row } from '@/components/SettingsRows';
import { EngineStatusLine } from '@/components/LocalModelStatus';
import { useLocalLlmStatus } from '@/lib/useLocalLlmStatus';
import { settingsButtons } from './settingsCopy';
import { rowCopy } from './settingsRowCopy';
import { LocalModelModal } from './LocalModelModal';

/** The Local Model row: the engine's status and the button to its model list. */
export function LocalModelRow() {
  const engine = useLocalLlmStatus();
  const [showManager, setShowManager] = useState(false);
  return (
    <>
      <Row {...rowCopy('localModel')}>
        <div className="flex items-center gap-3">
          <Button type="button" variant="outline" onClick={() => setShowManager(true)}>{settingsButtons().manageModels}</Button>
          <EngineStatusLine engine={engine} />
        </div>
      </Row>
      <LocalModelModal open={showManager} onOpenChange={setShowManager} />
    </>
  );
}
