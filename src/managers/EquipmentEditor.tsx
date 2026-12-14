import { useTranslation } from 'react-i18next';
import { useHelpFocus } from '@/lib/formaquestion/helpFocus';
import { EQUIPMENT_FOCUS } from '@/lib/formaquestion/sharedFocus';
import SlotsSection from './SlotsSection';
import BodiesSection from './BodiesSection';
import PlacementsSection from './PlacementsSection';

/** The Items tab's Equipment Settings entry: the world's slots, its Bodies and the player's starting items. */
const EquipmentEditor = () => {
  const { t } = useTranslation('editor');
  useHelpFocus(EQUIPMENT_FOCUS);
  return (
    <div className="space-y-6" data-testid="equipment-editor">
      <h2 className="font-medium">{t(($) => $.editor.equipmentEditor.equipmentSettings)}</h2>
      <SlotsSection />
      <BodiesSection />
      <PlacementsSection
        where={{ kind: 'you' }}
        label={t(($) => $.editor.equipmentEditor.personaItems)}
        hint={t(($) => $.editor.equipmentEditor.personaItemsHint)}
      />
    </div>
  );
};

export default EquipmentEditor;
