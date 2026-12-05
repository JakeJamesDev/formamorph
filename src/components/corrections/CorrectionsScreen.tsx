import { useTranslation } from 'react-i18next';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { CorrectionAccessOptions } from '@/components/corrections/correctionAccess';
import { MyCorrections } from '@/components/corrections/MyCorrections';
import { ReviewQueue } from '@/components/corrections/ReviewQueue';
import { reviewsAny, useReviewerRole } from '@/components/corrections/reviewerRole';
import { StringsList } from '@/components/corrections/StringsList';

/** The parts of the corrections screen. Review shows for a reviewer or staff only. */
export type CorrectionsTab = 'strings' | 'mine' | 'review';

export const isCorrectionsTab = (value: unknown): value is CorrectionsTab =>
  value === 'strings' || value === 'mine' || value === 'review';

interface CorrectionsScreenProps extends CorrectionAccessOptions {
  tab: CorrectionsTab;
  onTabChange: (tab: CorrectionsTab) => void;
}

const PANE = 'mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border data-[state=inactive]:hidden';

/** The strings list, My Corrections and the review queue, for the app's dialog and the site's page alike. */
export function CorrectionsScreen({ tab, onTabChange, onSignIn, privacyPromptElsewhere }: CorrectionsScreenProps) {
  const { t } = useTranslation('shared');
  const accessOptions = { onSignIn, privacyPromptElsewhere };
  const role = useReviewerRole();
  // Drawn while the role loads when requested: the opening dialog focuses, and so selects, a drawn tab.
  const showReview = role === null ? tab === 'review' : reviewsAny(role);

  return (
    <Tabs
      surfaceTabs="corrections"
      value={tab}
      onValueChange={(next) => { if (isCorrectionsTab(next)) onTabChange(next); }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <TabsList className="self-start">
        <TabsTrigger value="strings">{t(($) => $.shared.corrections.tabs.strings)}</TabsTrigger>
        <TabsTrigger value="mine">{t(($) => $.shared.corrections.tabs.mine)}</TabsTrigger>
        {showReview && <TabsTrigger value="review">{t(($) => $.shared.corrections.tabs.review)}</TabsTrigger>}
      </TabsList>
      <TabsContent value="strings" className={PANE}>
        <StringsList accessOptions={accessOptions} />
      </TabsContent>
      <TabsContent value="mine" className={PANE}>
        <ScrollArea className="min-h-0 flex-1">
          <MyCorrections accessOptions={accessOptions} />
        </ScrollArea>
      </TabsContent>
      <TabsContent value="review" className={PANE}>
        {/* Mounted only while open, so leaving the tab clears the handled rows. */}
        {tab !== 'review' ? null : role === null ? (
          <p className="p-4 text-label text-muted-foreground">{t(($) => $.shared.corrections.loading)}</p>
        ) : reviewsAny(role) ? (
          <ReviewQueue role={role} accessOptions={accessOptions} />
        ) : (
          <p data-no-role className="p-4 text-label text-muted-foreground">{t(($) => $.shared.corrections.review.noRole)}</p>
        )}
      </TabsContent>
    </Tabs>
  );
}
