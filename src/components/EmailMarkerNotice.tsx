import type { ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { EmailNoticeReason } from '@/services/AuthService';

/** Why no more email goes to the address. */
function cause(t: TFunction<'shared'>, reason: EmailNoticeReason): string {
  switch (reason) {
    case 'bounce': return t(($) => $.shared.emailMarker.causeBounce);
    case 'complaint': return t(($) => $.shared.emailMarker.causeComplaint);
    case 'unknown': return t(($) => $.shared.emailMarker.causeUnknown);
  }
}

/** The website's Questions board, which staff read. */
export const QUESTIONS_BOARD_PATH = '/feedback?board=questions';

/** Builds one link in the notice from its text, so each surface supplies its own control. */
type LinkSlot = (text: string) => ReactNode;

interface EmailMarkerLinesProps {
  reason: EmailNoticeReason;
  /** The link to the Questions board, which staff read. */
  feedback: LinkSlot;
  /** The link to the account page, for a surface that has no address field of its own. */
  account?: LinkSlot;
}

/** One link of a catalog sentence: the slot builds it from the text the sentence wraps in its tag. */
function SlotLink({ slot, children }: { slot: LinkSlot; children?: ReactNode }) {
  const text = Array.isArray(children) ? children.join('') : String(children ?? '');
  return <>{slot(text)}</>;
}

/** The notice's sentences, for a page that supplies its own heading. */
export function EmailMarkerLines({ reason, feedback, account }: EmailMarkerLinesProps) {
  const { t } = useTranslation('shared');
  return (
    <>
      <p>{cause(t, reason)} {t(($) => $.shared.emailMarker.passwordReset)}</p>
      <p>
        {account
          ? <Trans t={t} i18nKey={($) => $.shared.emailMarker.saveOnAccount} components={{ account: <SlotLink slot={account} /> }} />
          : t(($) => $.shared.emailMarker.saveDifferent)}
        {' '}<Trans t={t} i18nKey={($) => $.shared.emailMarker.askStaff} components={{ feedback: <SlotLink slot={feedback} /> }} />
      </p>
    </>
  );
}

/** The marked-address callout in an account's email section. */
export function EmailMarkerNotice(props: EmailMarkerLinesProps) {
  const { t } = useTranslation('shared');
  return (
    <div role="status" className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden />
      <div className="space-y-1 text-label text-muted-foreground">
        <p className="font-bold text-destructive">{t(($) => $.shared.emailMarker.title)}</p>
        <EmailMarkerLines {...props} />
      </div>
    </div>
  );
}
