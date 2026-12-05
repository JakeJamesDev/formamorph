import { useTranslation } from 'react-i18next';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { CorrectionAccessOptions } from '@/components/corrections/correctionAccess';
import { MyCorrections } from '@/components/corrections/MyCorrections';
import { StringsList } from '@/components/corrections/StringsList';

/** The two parts of the corrections screen. */
export type CorrectionsTab = 'strings' | 'mine';

export const isCorrectionsTab = (value: unknown): value is CorrectionsTab => value === 'strings' || value === 'mine';

interface CorrectionsScreenProps extends CorrectionAccessOptions {
  tab: CorrectionsTab;
  onTabChange: (tab: CorrectionsTab) => void;
}

/** The strings list and My Corrections, for the app's dialog and the site's page alike. */
export function CorrectionsScreen({ tab, onTabChange, onSignIn, privacyPromptElsewhere }: CorrectionsScreenProps) {
  const { t } = useTranslation('shared');
  const accessOptions = { onSignIn, privacyPromptElsewhere };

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
      </TabsList>
      <TabsContent value="strings" className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border data-[state=inactive]:hidden">
        <StringsList accessOptions={accessOptions} />
      </TabsContent>
      <TabsContent value="mine" className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border data-[state=inactive]:hidden">
        <ScrollArea className="min-h-0 flex-1">
          <MyCorrections accessOptions={accessOptions} />
        </ScrollArea>
      </TabsContent>
    </Tabs>
  );
}
