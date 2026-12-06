import { ArrowLeft, ArrowLeftRight, ArrowRight } from 'lucide-react';
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import type { ConnectionDirection } from '@/lib/connectionEditing';

/** The icon of each Travel choice, read from the end being edited. */
export const TRAVEL_ICONS: Record<ConnectionDirection, typeof ArrowRight> = {
  'two-way': ArrowLeftRight,
  outgoing: ArrowRight,
  incoming: ArrowLeft,
};

/** How one Travel choice reads on a surface: a word beside its icon, or a tooltip on the icon alone. */
export type TravelChoiceLabel = { word: string } | { tip: string };

/** The text a Travel choice reads as, whichever form it takes. */
export const travelLabelText = (label: TravelChoiceLabel): string => ('word' in label ? label.word : label.tip);

/** The Travel choices on a location's panel, in the fixed English the help world index reads. */
export const PANEL_TRAVEL_LABELS: Record<ConnectionDirection, TravelChoiceLabel> = {
  'two-way': { word: fixedEnglish('Both Ways') },
  outgoing: { word: fixedEnglish('To There') },
  incoming: { word: fixedEnglish('To Here') },
};

/** The Travel choices on a location's panel, worded from that location, as the editor shows them. */
export const panelTravelLabels = (): Record<ConnectionDirection, TravelChoiceLabel> => ({
  'two-way': { word: i18n.t(($) => $.editor.connectionTravel.bothWays) },
  outgoing: { word: i18n.t(($) => $.editor.connectionTravel.toThere) },
  incoming: { word: i18n.t(($) => $.editor.connectionTravel.toHere) },
});
