import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import type { AccessPurpose, CorrectionAccess } from '@/components/corrections/correctionAccess';
import { AGREEMENT_URL, CorrectionMarkdown } from '@/components/corrections/CorrectionMarkdown';

/** The step the access flow waits on, in place of the action that started it. Nothing while no step is open. */
export function CorrectionAccessStep({ access, className }: { access: CorrectionAccess; className?: string }) {
  const { t } = useTranslation('shared');
  const { step, busy, error } = access;
  if (!step) return null;

  const signInSentence = (purpose: AccessPurpose) => {
    switch (purpose) {
      case 'send': return t(($) => $.shared.corrections.access.signInToSend);
      case 'vote': return t(($) => $.shared.corrections.access.signInToVote);
      case 'mine': return t(($) => $.shared.corrections.access.signInToSeeMine);
      case 'withdraw': return t(($) => $.shared.corrections.access.signInToWithdraw);
      case 'review': return t(($) => $.shared.corrections.access.signInToReview);
    }
  };

  const errorLine = <p role="alert" className="min-h-5 text-label text-destructive">{error ?? ''}</p>;

  if (step.kind === 'signIn') {
    return (
      <section data-access-step="signIn" className={cn('flex flex-col gap-3', className)}>
        <p className="text-body">{signInSentence(step.purpose)}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={access.cancel}>{t(($) => $.shared.corrections.access.cancel)}</Button>
          <Button type="button" onClick={access.signIn}>{t(($) => $.shared.corrections.access.signIn)}</Button>
        </div>
      </section>
    );
  }

  const policy = step.kind === 'policy';
  return (
    <section data-access-step={step.kind} className={cn('flex min-h-0 flex-col gap-3', className)}>
      <h3 className="text-title font-semibold">
        {policy ? step.policy.title : t(($) => $.shared.corrections.access.agreementTitle)}
      </h3>
      <p className="text-body">
        {policy
          ? t(($) => $.shared.corrections.access.policyLead)
          : step.changed ? t(($) => $.shared.corrections.access.agreementChanged) : t(($) => $.shared.corrections.access.agreementLead)}
      </p>
      <ScrollArea className="h-56 min-h-0 rounded-md border bg-background">
        <div className="p-3"><CorrectionMarkdown text={policy ? step.policy.body : step.agreement.body} /></div>
      </ScrollArea>
      {!policy && (
        <a href={AGREEMENT_URL} target="_blank" rel="noopener noreferrer" className="text-label text-primary underline">
          {t(($) => $.shared.corrections.access.agreementFullText)}
        </a>
      )}
      {errorLine}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={access.cancel}>{t(($) => $.shared.corrections.access.cancel)}</Button>
        <Button type="button" disabled={busy} onClick={policy ? access.acceptPolicy : access.acceptAgreement}>
          {t(($) => $.shared.corrections.access.accept)}
        </Button>
      </div>
    </section>
  );
}
