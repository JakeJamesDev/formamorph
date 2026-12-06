import { Trans, useTranslation } from 'react-i18next';
import { Hint } from '@/components/ui/typography';

/** Why a Persona-Only entity and the Custom Persona have no Placement or Known In. */
export default function PersonaPresenceHint() {
  const { t } = useTranslation('editor');
  return <Hint><Trans t={t} i18nKey={($) => $.editor.personaPresenceHint.playsAsPlayer} components={{ b: <b /> }} /></Hint>;
}
