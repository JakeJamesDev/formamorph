import { Meta } from '@/components/ui/typography';
import { LINK_EXPLANATIONS } from '@/lib/librarySources';
import { cn } from '@/lib/utils';

type LinkExplanationKey = keyof typeof LINK_EXPLANATIONS;

/** What the link choice does. It holds the space of the longest of `choices`, so a change moves nothing. */
export function LinkExplanation({ value, choices }: { value: LinkExplanationKey; choices: readonly LinkExplanationKey[] }) {
  return (
    <div className="grid">
      {choices.map((key) => (
        <Meta as="p" key={key} className={cn('col-start-1 row-start-1', key !== value && 'invisible')}>{LINK_EXPLANATIONS[key]}</Meta>
      ))}
    </div>
  );
}
