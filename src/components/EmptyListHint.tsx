import { useTranslation } from 'react-i18next';
import { Hint } from '@/components/ui/typography';

/** The lists that offer "add a group or …" in advanced mode. */
type GroupedListNoun = 'entities' | 'stats' | 'traits';
/** What an empty World Editor list holds. */
export type EmptyListNoun = GroupedListNoun | 'dictionaries' | 'entries' | 'locations' | 'placeholders';

/** Shared empty-state hint for the World Editor's list/tree tabs. One place so every tab reads the same. */
export function EmptyListHint(props: { noun: GroupedListNoun; grouped?: boolean } | { noun: Exclude<EmptyListNoun, GroupedListNoun>; grouped?: never }) {
  const { t } = useTranslation('game');
  const text = (() => {
    switch (props.noun) {
      case 'dictionaries': return t(($) => $.game.emptyList.dictionaries);
      case 'entities': return props.grouped ? t(($) => $.game.emptyList.entitiesGrouped) : t(($) => $.game.emptyList.entities);
      case 'entries': return t(($) => $.game.emptyList.entries);
      case 'locations': return t(($) => $.game.emptyList.locations);
      case 'placeholders': return t(($) => $.game.emptyList.placeholders);
      case 'stats': return props.grouped ? t(($) => $.game.emptyList.statsGrouped) : t(($) => $.game.emptyList.stats);
      case 'traits': return props.grouped ? t(($) => $.game.emptyList.traitsGrouped) : t(($) => $.game.emptyList.traits);
    }
  })();
  return <Hint className="p-2">{text}</Hint>;
}
