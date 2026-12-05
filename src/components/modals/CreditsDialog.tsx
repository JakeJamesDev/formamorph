import { useEffect, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Award, Heart, Languages, Scale, type LucideIcon } from 'lucide-react';
import { CorrectionCreditsList, useCorrectionCredits, type CreditsRead } from '@/components/corrections/CorrectionCredits';
import { supportersThanks, SupportersWall } from '@/components/SupportersWall';
import { CollapsingTabsList } from '@/components/ui/collapsing-tabs-list';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Hint } from '@/components/ui/typography';
import { useAgeGate } from '@/contexts/AgeGateContext';
import { useUserProfile } from '@/contexts/userProfileStore';
import { useDevRoute } from '@/lib/devRouter';
import { COMMUNITY_ENABLED } from '@/lib/featureFlags';
import { isDesktop } from '@/lib/imageGen/desktop';
import { ITEM_ICON_AUTHORS } from '@/lib/itemIcons';
import { LicensesPanel, useNotices } from './LicensesPanel';
import { formatList } from '@/i18n/formatLocale';
import { fixedEnglish } from '@/lib/fixedEnglish';

type CreditsTab = 'credits' | 'supporters' | 'corrections' | 'licenses';

const creditsTabs: readonly { value: CreditsTab; icon: LucideIcon }[] = [
  { value: 'credits', icon: Award },
  { value: 'supporters', icon: Heart },
  { value: 'corrections', icon: Languages },
  { value: 'licenses', icon: Scale },
];

/** How long the tab strip waits for the text credits before it draws without them. */
export const CORRECTION_CREDITS_WAIT_MS = 2000;

// Proper names, projects and licenses stay English.
const CREDIT_NAMES = {
  creator: fixedEnglish('Jake James'),
  originalCreator: fixedEnglish('FieryLionite'),
  originalProject: fixedEnglish('Formamorph'),
  iconSite: fixedEnglish('game-icons.net'),
  ccBy3: fixedEnglish('CC BY 3.0'),
  ccBy3Url: fixedEnglish('creativecommons.org/licenses/by/3.0'),
  litBank: fixedEnglish('LitBank'),
  litBankAuthor: fixedEnglish('David Bamman'),
  litBankRepo: fixedEnglish('github.com/dbamman/litbank'),
  ccBy4: fixedEnglish('CC BY 4.0'),
  ccBy4Url: fixedEnglish('creativecommons.org/licenses/by/4.0'),
  llamaCpp: fixedEnglish('llama.cpp'),
};

const LINK = 'text-primary hover:underline';
// Every credited name shares one style, so the icon authors are as prominent as the rest.
const NAME = 'text-body font-semibold';

/** `Trans` fills in the children from the sentence's tag. */
function ExternalLink({ href, children }: { href: string; children?: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>{children}</a>;
}

// DEV: `fixture=supporters` serves a canned wall.
const loadDevSupporters = import.meta.env.DEV
  ? () => import('@/lib/devSupportersSample').then((sample) => sample.DEV_SUPPORTERS)
  : undefined;

/** The tab strip. It mounts with the dialog's content, so every open starts on Credits. */
function CreditsTabs() {
  const { t } = useTranslation('game');
  const { attested } = useAgeGate();
  const { openProfile } = useUserProfile();
  const devRoute = useDevRoute();
  const devSupporters = import.meta.env.DEV && devRoute?.modal === 'credits' && devRoute.tab === 'supporters';
  const devLicenses = import.meta.env.DEV && devRoute?.modal === 'credits' && devRoute.tab === 'licenses';
  const devCorrections = import.meta.env.DEV && devRoute?.modal === 'credits' && devRoute.tab === 'corrections';
  const [tab, setTab] = useState<CreditsTab>(
    devSupporters ? 'supporters' : devLicenses ? 'licenses' : devCorrections ? 'corrections' : 'credits',
  );

  // The notices file is read the first time the Licenses tab opens, then kept for this open.
  const [licensesOpened, setLicensesOpened] = useState(devLicenses);
  const notices = useNotices(licensesOpened);
  const selectTab = (next: string) => {
    if (next === 'licenses') setLicensesOpened(true);
    setTab(next as CreditsTab);
  };

  // `attested` is always true with community off, so both checks are needed.
  const showSupporters = COMMUNITY_ENABLED && attested;
  const credits = useCorrectionCredits(showSupporters);
  // The strip draws once the text credits settle, so their tab never appears under the reader within one visit.
  const [waited, setWaited] = useState(false);
  const [settled, setSettled] = useState<CreditsRead | null>(showSupporters ? null : { status: 'failed' });
  if (settled === null && (credits.status !== 'loading' || waited)) setSettled(waited && credits.status === 'loading' ? { status: 'failed' } : credits);
  useEffect(() => {
    if (settled !== null) return;
    const timer = setTimeout(() => setWaited(true), CORRECTION_CREDITS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [settled]);
  const correctionLists = settled?.status === 'ready' ? settled.lists : [];
  const showCorrections = correctionLists.length > 0;

  const home: CreditsTab = 'credits';
  if (tab === 'supporters' && !showSupporters) setTab(home);
  if (tab === 'corrections' && settled !== null && !showCorrections) setTab(home);

  const tabLabel = (value: CreditsTab): string => {
    switch (value) {
      case 'credits': return t(($) => $.game.creditsDialog.tabCredits);
      case 'supporters': return t(($) => $.game.creditsDialog.tabSupporters);
      case 'corrections': return t(($) => $.game.creditsDialog.tabCorrections);
      case 'licenses': return t(($) => $.game.creditsDialog.tabLicenses);
    }
  };
  const tabs = creditsTabs
    .filter((option) => (showSupporters || option.value !== 'supporters') && (showCorrections || option.value !== 'corrections'))
    .map((option) => ({ ...option, label: tabLabel(option.value) }));

  return (
    <Tabs surfaceTabs="credits" value={tab} onValueChange={selectTab} className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
      {/* A row, because `hug` sizes the strip by its flex basis. Its height holds while the strip waits. */}
      <div data-credits-strip className="flex min-h-9 justify-center sm:justify-start">
        {settled !== null && (
          <CollapsingTabsList
            hug
            tabs={tabs}
            value={tab}
            aria-label={t(($) => $.game.creditsDialog.sections)}
          />
        )}
      </div>
      <TabsContent value="credits" className="min-h-0 flex-1">
        <ScrollArea className="h-full">
          <ul className="space-y-3">
            <li>
              <div className={NAME}>{CREDIT_NAMES.creator}</div>
              <Hint>{t(($) => $.game.creditsDialog.creatorOfFormamorph)}</Hint>
            </li>
            <li>
              <div className={NAME}>{CREDIT_NAMES.originalCreator}</div>
              <Hint>
                <Trans
                  t={t}
                  i18nKey={($) => $.game.creditsDialog.originalCreator}
                  values={{ project: CREDIT_NAMES.originalProject }}
                  components={{ link: <ExternalLink href="https://github.com/FieryLionite/formamorph" /> }}
                />
              </Hint>
            </li>
            <li>
              <div className={NAME}>{formatList(ITEM_ICON_AUTHORS)}</div>
              <Hint>
                <Trans
                  t={t}
                  i18nKey={($) => $.game.creditsDialog.itemIcons}
                  values={{ site: CREDIT_NAMES.iconSite, license: CREDIT_NAMES.ccBy3, licenseUrl: CREDIT_NAMES.ccBy3Url }}
                  components={{
                    site: <ExternalLink href="https://game-icons.net" />,
                    licenseLink: <ExternalLink href="https://creativecommons.org/licenses/by/3.0/" />,
                  }}
                />
              </Hint>
            </li>
            <li>
              <div className={NAME}>{CREDIT_NAMES.litBank}</div>
              <Hint>
                <Trans
                  t={t}
                  i18nKey={($) => $.game.creditsDialog.litBank}
                  values={{
                    author: CREDIT_NAMES.litBankAuthor, repo: CREDIT_NAMES.litBankRepo,
                    license: CREDIT_NAMES.ccBy4, licenseUrl: CREDIT_NAMES.ccBy4Url,
                  }}
                  components={{
                    repo: <ExternalLink href="https://github.com/dbamman/litbank" />,
                    licenseLink: <ExternalLink href="https://creativecommons.org/licenses/by/4.0/" />,
                  }}
                />
              </Hint>
            </li>
            {isDesktop() && (
              <li>
                <div className={NAME}>{CREDIT_NAMES.llamaCpp}</div>
                <Hint>{t(($) => $.game.creditsDialog.llamaCpp)}</Hint>
              </li>
            )}
          </ul>
        </ScrollArea>
      </TabsContent>
      {showSupporters && (
        <TabsContent value="supporters" className="min-h-0 flex-1">
          <ScrollArea className="h-full">
            <div className="space-y-4">
              <Hint>{supportersThanks()}</Hint>
              <SupportersWall
                load={devSupporters && devRoute?.fixture === 'supporters' ? loadDevSupporters : undefined}
                renderName={(supporter, className) => (
                  <button
                    type="button"
                    className={className}
                    onClick={() => openProfile(supporter.id, supporter.username)}
                  >
                    {supporter.username}
                  </button>
                )}
              />
            </div>
          </ScrollArea>
        </TabsContent>
      )}
      {showCorrections && (
        <TabsContent value="corrections" className="min-h-0 flex-1">
          <ScrollArea className="h-full">
            <div className="space-y-4">
              <Hint>{t(($) => $.game.creditsDialog.correctionsLead)}</Hint>
              <CorrectionCreditsList lists={correctionLists} />
            </div>
          </ScrollArea>
        </TabsContent>
      )}
      <TabsContent value="licenses" className="min-h-0 flex-1">
        <LicensesPanel {...notices} />
      </TabsContent>
    </Tabs>
  );
}

/** The credit the Main Menu footer opens. Only the Supporters tab needs a network. */
export function CreditsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation('game');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent surface="credits" className="flex h-[720px] max-h-[85dvh] flex-col sm:max-w-[720px]">
        <DialogHeader>
          <DialogTitle>{t(($) => $.game.creditsDialog.title)}</DialogTitle>
          <DialogDescription className="sr-only">{t(($) => $.game.creditsDialog.description)}</DialogDescription>
        </DialogHeader>
        <CreditsTabs />
      </DialogContent>
    </Dialog>
  );
}
