import { useEffect, useState } from 'react';
import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CorrectionsScreen, type CorrectionsTab } from '@/components/corrections/CorrectionsScreen';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { requestSignIn } from '@/lib/signInStore';

interface CorrectionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The tab to open on; the dev route lands on either. */
  initialTab?: CorrectionsTab;
}

const signIn = () => requestSignIn();

const FIRST_TAB: CorrectionsTab = 'strings';

/** The app's corrections screen: every text of Formamorph to correct, and the player's own corrections. */
export function CorrectionsDialog({ open, onOpenChange, initialTab }: CorrectionsDialogProps) {
  const { t } = useTranslation('shared');
  const [tab, setTab] = useState<CorrectionsTab>(initialTab ?? FIRST_TAB);
  // Closing resets to the first tab; a request runs second, so it wins even while the dialog mounts closed.
  useEffect(() => { if (!open) setTab(FIRST_TAB); }, [open]);
  useEffect(() => { if (initialTab) setTab(initialTab); }, [initialTab]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent surface="corrections" aria-describedby={undefined} className="flex h-[90dvh] flex-col overflow-hidden sm:max-w-[1100px]">
        <DialogHeader className="flex-shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <Languages aria-hidden className="h-4 w-4" /> {t(($) => $.shared.corrections.title)}
          </DialogTitle>
        </DialogHeader>
        {/* `min-w-0`: DialogContent is a grid, so a long row would widen it past its max width. */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* The app's Privacy Policy prompt answers a refusal, so the screen draws no second one. */}
          <CorrectionsScreen tab={tab} onTabChange={setTab} onSignIn={signIn} privacyPromptElsewhere />
        </div>
      </DialogContent>
    </Dialog>
  );
}
