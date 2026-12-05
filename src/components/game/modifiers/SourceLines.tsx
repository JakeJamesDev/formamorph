import { useTranslation } from 'react-i18next';
import { Meta } from '@/components/ui/typography';
import { sourceName, timeText } from './modifierText';
import type { BodySourceView, TraitSourceView } from './types';

/** The line's parts, joined with a middle dot; a part that is null drops out. */
const joined = (...parts: (string | null)[]) => parts.filter((part): part is string => !!part).join(' · ');

/** What grants a trait, inside the trait's expansion: one line per source with its time left. */
export function TraitSourceList({ sources, traitName }: { sources: readonly TraitSourceView[]; traitName: string }) {
  const { t } = useTranslation('play');
  if (sources.length === 0) return null;
  return (
    <div className="mt-1">
      <Meta as="p" className="font-medium">{t(($) => $.play.traitSources.from)}</Meta>
      <ul aria-label={t(($) => $.play.traitSources.label, { trait: traitName })}>
        {sources.map(({ key, source, time }) => {
          const left = timeText(time);
          return (
            <li key={key} className="flex items-baseline gap-2 text-meta">
              <span className="min-w-0 flex-1 truncate">{sourceName(source)}</span>
              {left && <Meta className="shrink-0">{left}</Meta>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Names the Body in force and what set it, above the figure: "Wolf Form · Moonlit Curse · 6 h left". */
export function BodySourceLine({ view }: { view: BodySourceView }) {
  return (
    <Meta as="p" className="truncate px-1 pb-1">
      {joined(view.bodyName, sourceName(view.source), timeText(view.time))}
    </Meta>
  );
}
