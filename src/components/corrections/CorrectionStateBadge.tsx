import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import type { TranslationState } from '@/types';

/** The label of a string state. */
export function useStateLabel(): (state: TranslationState) => string {
  const { t } = useTranslation('shared');
  return (state) => {
    switch (state) {
      case 'draft': return t(($) => $.shared.corrections.state.draft);
      case 'reviewed': return t(($) => $.shared.corrections.state.reviewed);
      case 'needs-review': return t(($) => $.shared.corrections.state.needsReview);
      case 'missing': return t(($) => $.shared.corrections.state.missing);
    }
  };
}

/** A string's state, in a box of one width. The source language has no state and keeps the box empty. */
export function CorrectionStateBadge({ state }: { state: TranslationState | null }) {
  const label = useStateLabel();
  return (
    <span className="inline-flex w-32 shrink-0 justify-end">
      {state && (
        <Badge variant={state === 'reviewed' ? 'secondary' : state === 'needs-review' ? 'destructive' : 'outline'} className="whitespace-nowrap">
          {label(state)}
        </Badge>
      )}
    </span>
  );
}
