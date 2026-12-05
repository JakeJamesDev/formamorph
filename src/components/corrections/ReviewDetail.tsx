import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ListDetailBack } from '@/components/ui/list-detail';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import { Tip } from '@/components/ui/tooltip';
import { useMountedRef } from '@/lib/useMountedRef';
import { cn } from '@/lib/utils';
import AuthService from '@/services/AuthService';
import CorrectionService from '@/services/CorrectionService';
import type { AcceptBody, CorrectionAccount, CorrectionEntry, ReviewCorrection, ReviewDecision, ReviewQueueItem, TranslationState } from '@/types';
import { codeOf, messageOf, paramsOf, type AccessPurpose, type CorrectionAccess } from '@/components/corrections/correctionAccess';
import { CorrectionAccessStep } from '@/components/corrections/CorrectionAccessStep';
import { CorrectionEntryText, stringId } from '@/components/corrections/CorrectionEntryText';
import { CorrectionStateBadge } from '@/components/corrections/CorrectionStateBadge';
import { FlagDialog } from '@/components/corrections/FlagDialog';
import { pluralFormsOf, useFormLabel } from '@/components/corrections/pluralForms';
import { wordDiff } from '@/components/corrections/wordDiff';

/** What a reviewer did to a string in this visit. */
export type ReviewAction = 'accepted' | 'declined' | 'confirmed';

/** A handled row: the action and the decision that undo takes. */
export interface HandledString {
  action: ReviewAction;
  decisionId: string;
}

interface ReviewDetailProps {
  language: string;
  /** The source language: its strings have no state to confirm. */
  source: boolean;
  item: ReviewQueueItem;
  handled: HandledString | null;
  access: CorrectionAccess;
  onDecided: (handled: HandledString) => void;
  onUndone: () => void;
  /** `language:userId` of each person flagged in this visit. */
  flagged: ReadonlySet<string>;
  onFlagged: (key: string) => void;
}

/** The key a flag is held under for one visit. */
export const flagKey = (language: string, userId: string) => `${language}:${userId}`;

/** One look for the pane's section headings. */
const SECTION = 'block text-meta font-medium uppercase tracking-wide text-muted-foreground';

/** The states "shown text is right" applies to. */
const confirmableStates: readonly (TranslationState | null)[] = ['draft', 'needs-review'];

/** The choice that sends the reviewer's own text. */
// eslint-disable-next-line no-restricted-syntax -- a radio value beside correction ids, never shown
const OWN = 'own';

type Outcome =
  | { kind: 'error'; message: string }
  /** A second accept was refused; the accepted one can be undone. */
  | { kind: 'alreadyAccepted'; message: string; decisionId: string }
  | { kind: 'undone' };

const asFields = (entry: CorrectionEntry | null, forms: string[] | null): Record<string, string> =>
  forms === null ? { text: entry?.text ?? '' } : Object.fromEntries(forms.map((form) => [form, entry?.forms?.[form] ?? '']));

const sameFields = (a: Record<string, string>, b: Record<string, string>) =>
  Object.keys(a).every((key) => a[key].trim().normalize('NFC') === (b[key] ?? '').trim().normalize('NFC'));

/** `next` with the words that `base` lacks marked, form by form. */
function DiffEntry({ base, next }: { base: CorrectionEntry | null; next: CorrectionEntry }) {
  const formLabel = useFormLabel();
  const marked = (from: string, to: string) => wordDiff(from, to).map((part, index) => {
    if (part.kind === 'added') return <ins key={index} data-diff="added" className="rounded-sm bg-primary/20 text-foreground no-underline">{part.text}</ins>;
    if (part.kind === 'removed') return <del key={index} data-diff="removed" className="text-muted-foreground">{part.text}</del>;
    return <span key={index}>{part.text}</span>;
  });
  if (next.forms === undefined) {
    return <span className="break-words [overflow-wrap:anywhere]">{marked(base?.text ?? '', next.text)}</span>;
  }
  return (
    <span className="block space-y-0.5 break-words [overflow-wrap:anywhere]">
      {Object.keys(next.forms).map((form) => (
        <span key={form} className="block">
          <span className="text-muted-foreground">{formLabel(form)}: </span>{marked(base?.forms?.[form] ?? '', next.forms[form])}
        </span>
      ))}
    </span>
  );
}

/** One string of the queue: its English, the shown text, the corrections to choose from, the text to accept, and the three actions. */
export function ReviewDetail({ language, source, item, handled, access, onDecided, onUndone, flagged, onFlagged }: ReviewDetailProps) {
  const { t } = useTranslation('shared');
  const formLabel = useFormLabel();
  const mounted = useMountedRef();
  const forms = useMemo(
    () => (item.english.forms === undefined ? null : pluralFormsOf(language, item.english)),
    [language, item.english],
  );
  const first = item.corrections[0] ?? null;
  const [choice, setChoice] = useState<string>(first?.id ?? OWN);
  const [fields, setFields] = useState(() => asFields(first ? first.proposed : item.current, forms));
  const [reason, setReason] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [working, setWorking] = useState(false);
  const [flagging, setFlagging] = useState<CorrectionAccount | null>(null);
  const selfId = String(AuthService.getCurrentUser()?.id ?? '');

  const id = stringId(item);
  const ref = { namespace: item.namespace, key: item.key };
  const chosen = item.corrections.find((correction) => correction.id === choice) ?? null;
  const entry = (): CorrectionEntry =>
    forms === null ? { text: fields.text } : { forms: Object.fromEntries(forms.map((form) => [form, fields[form]])) };

  const choose = (next: string) => {
    setChoice(next);
    const correction = item.corrections.find((candidate) => candidate.id === next);
    setFields(asFields(correction ? correction.proposed : item.current, forms));
  };

  const decided = handled !== null;
  const confirmable = confirmableStates.includes(item.state);
  const empty = Object.values(fields).some((value) => value.trim() === '');
  const ownUnchanged = choice === OWN && sameFields(fields, asFields(item.current, forms));
  const idle = !decided && !working && !access.busy;

  /** Runs one action behind the access steps; a refusal stays on the row, which stays not handled. */
  const act = (purpose: AccessPurpose, action: ReviewAction, call: () => Promise<ReviewDecision>) => {
    setOutcome(null);
    access.run(purpose, async () => {
      setWorking(true);
      try {
        const decision = await call();
        // The queue outlives this pane, so a decision reaches its row even after the reviewer moved on.
        onDecided({ action, decisionId: decision.decisionId });
      } finally {
        if (mounted.current) setWorking(false);
      }
    }, (error) => {
      if (!mounted.current) return;
      const decisionId = paramsOf(error).decisionId;
      if (codeOf(error) === 'STRING_ALREADY_ACCEPTED' && typeof decisionId === 'string') {
        setOutcome({ kind: 'alreadyAccepted', message: messageOf(error), decisionId });
      } else {
        setOutcome({ kind: 'error', message: messageOf(error) });
      }
    });
  };

  const accept = () => {
    const text = entry();
    const trimmedReason = reason.trim() || undefined;
    let body: AcceptBody;
    let asWritten = false;
    if (chosen) {
      asWritten = sameFields(fields, asFields(chosen.proposed, forms));
      body = asWritten ? { correctionId: chosen.id, reason: trimmedReason } : { correctionId: chosen.id, proposed: text, reason: trimmedReason };
    } else {
      body = { proposed: text, reason: trimmedReason };
    }
    // Own or edited text is the reviewer's writing, so it passes the contributor agreement first.
    act(asWritten ? 'review' : 'send', 'accepted', () => CorrectionService.accept(language, ref, body));
  };
  const declineAll = () => act('review', 'declined', () => CorrectionService.declineAll(language, ref, reason.trim()));
  const confirm = () => act('review', 'confirmed', () => CorrectionService.confirm(language, ref, reason.trim() || undefined));

  const undo = (decisionId: string, after: () => void) => {
    setOutcome(null);
    access.run('review', async () => {
      setWorking(true);
      try {
        await CorrectionService.undo(language, decisionId);
        after();
      } finally {
        if (mounted.current) setWorking(false);
      }
    }, (error) => { if (mounted.current) setOutcome({ kind: 'error', message: messageOf(error) }); });
  };

  const confirmBlocked = source
    ? t(($) => $.shared.corrections.review.confirmSource)
    : item.state === 'reviewed'
      ? t(($) => $.shared.corrections.review.confirmReviewed)
      : t(($) => $.shared.corrections.review.confirmMissing);

  const handledLine = (action: ReviewAction) => {
    switch (action) {
      case 'accepted': return t(($) => $.shared.corrections.review.handled.accepted);
      case 'declined': return t(($) => $.shared.corrections.review.handled.declined);
      case 'confirmed': return t(($) => $.shared.corrections.review.handled.confirmed);
    }
  };

  const outcomeLine = () => {
    if (handled) {
      return (
        <span role="status" className="flex flex-wrap items-center gap-2">
          <span>{handledLine(handled.action)}</span>
          <Button type="button" size="xs" variant="outline" disabled={working || access.busy} onClick={() => undo(handled.decisionId, onUndone)}>
            {t(($) => $.shared.corrections.review.undo)}
          </Button>
        </span>
      );
    }
    if (!outcome) return null;
    if (outcome.kind === 'undone') return <span role="status">{t(($) => $.shared.corrections.review.undoneOther)}</span>;
    if (outcome.kind === 'error') return <span role="alert" className="text-destructive">{outcome.message}</span>;
    return (
      <span role="alert" className="flex flex-wrap items-center gap-2">
        <span className="text-destructive">{outcome.message}</span>
        <Button type="button" size="xs" variant="outline" disabled={working || access.busy}
          onClick={() => undo(outcome.decisionId, () => { if (mounted.current) setOutcome({ kind: 'undone' }); })}>
          {t(($) => $.shared.corrections.review.undoAccepted)}
        </Button>
      </span>
    );
  };

  const reasons = [
    t(($) => $.shared.corrections.review.reasons.notACorrection),
    t(($) => $.shared.corrections.review.reasons.meaning),
    t(($) => $.shared.corrections.review.reasons.terms),
    t(($) => $.shared.corrections.review.reasons.currentRight),
  ];

  const correctionMeta = (correction: ReviewCorrection) => (
    <span className="block text-meta text-muted-foreground">
      {t(($) => $.shared.corrections.review.byline, {
        author: correction.author?.username ?? t(($) => $.shared.corrections.review.noAuthor),
        count: correction.votes,
      })}
      {correction.writtenAgainst ? (
        <span className="block">{t(($) => $.shared.corrections.others.olderEnglish)} <CorrectionEntryText entry={correction.writtenAgainst} /></span>
      ) : correction.olderEnglish && (
        <span className="block">{t(($) => $.shared.corrections.others.olderEnglishOnly)}</span>
      )}
      {correction.note && <span className="block">{t(($) => $.shared.corrections.review.note, { note: correction.note })}</span>}
    </span>
  );

  /** Flag for the author; none on the reviewer's own correction or one whose author is gone. */
  const flagAction = (correction: ReviewCorrection) => {
    const author = correction.author;
    if (!author || author.id === selfId) return null;
    const done = flagged.has(flagKey(language, author.id));
    return (
      <Button type="button" size="xs" variant="ghost" data-flag={author.username} disabled={done} className="m-1 min-w-16 shrink-0"
        aria-label={done ? undefined : t(($) => $.shared.corrections.flag.action, { name: author.username })}
        onClick={() => setFlagging(author)}>
        {done ? t(($) => $.shared.corrections.flag.done) : t(($) => $.shared.corrections.flag.button)}
      </Button>
    );
  };

  return (
    <div data-review-detail={id} className="relative flex h-full min-h-0 flex-col">
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-4 p-4">
          <div className="flex min-h-6 items-center justify-between gap-2">
            <ListDetailBack />
            <Tip tip={id}>
              <code tabIndex={0} className="min-w-0 flex-1 truncate text-meta text-muted-foreground">{id}</code>
            </Tip>
            <CorrectionStateBadge state={item.state} />
          </div>

          <div className="space-y-1">
            <div className={SECTION}>{t(($) => $.shared.corrections.detail.english)}</div>
            <div className="rounded-md border bg-muted/40 px-3 py-2 text-label"><CorrectionEntryText entry={item.english} /></div>
          </div>

          {!source && (
            <div className="space-y-1">
              <div className={SECTION}>{t(($) => $.shared.corrections.review.shownNow)}</div>
              <div className="rounded-md border bg-muted/40 px-3 py-2 text-label">
                {item.current
                  ? <CorrectionEntryText entry={item.current} />
                  : <span className="italic text-muted-foreground">{t(($) => $.shared.corrections.detail.notTranslated)}</span>}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div id={`review-choices-${id}`} className={SECTION}>{t(($) => $.shared.corrections.review.corrections)}</div>
            <ScrollArea data-choices className="h-48 rounded-md border">
              <RadioGroup
                aria-labelledby={`review-choices-${id}`}
                value={choice}
                onValueChange={choose}
                disabled={decided}
                className="gap-1 p-2"
              >
                {item.corrections.map((correction) => (
                  <div key={correction.id} data-correction-id={correction.id}
                    className={cn('flex items-start rounded-md border', choice === correction.id && 'border-primary')}>
                    {/* The label fills the row up to Flag, so a click anywhere in it chooses the correction. */}
                    <Label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 px-2 py-1.5 text-label font-normal">
                      <RadioGroupItem value={correction.id} className="mt-0.5" />
                      <span className="min-w-0 flex-1">
                        <DiffEntry base={item.current} next={correction.proposed} />
                        {correctionMeta(correction)}
                      </span>
                    </Label>
                    {flagAction(correction)}
                  </div>
                ))}
                <Label className={cn('flex cursor-pointer items-start gap-2 rounded-md border px-2 py-1.5 text-label font-normal', choice === OWN && 'border-primary')}>
                  <RadioGroupItem value={OWN} className="mt-0.5" />
                  <span className="min-w-0 flex-1">
                    {t(($) => $.shared.corrections.review.ownText)}
                    {item.corrections.length === 0 && (
                      <span className="block text-meta text-muted-foreground">{t(($) => $.shared.corrections.review.noCorrections)}</span>
                    )}
                  </span>
                </Label>
              </RadioGroup>
            </ScrollArea>
          </div>

          <div className="space-y-2">
            {forms === null ? (
              <>
                <Label htmlFor={`review-text-${id}`} className={SECTION}>{t(($) => $.shared.corrections.review.textToAccept)}</Label>
                <Textarea id={`review-text-${id}`} rows={3} value={fields.text} disabled={decided}
                  onChange={(event) => setFields({ text: event.target.value })} />
              </>
            ) : (
              <fieldset className="space-y-2" disabled={decided}>
                <legend className={SECTION}>{t(($) => $.shared.corrections.review.textToAccept)}</legend>
                {forms.map((form) => (
                  <div key={form} className="space-y-1">
                    <Label htmlFor={`review-text-${id}-${form}`} className="text-meta text-muted-foreground">{formLabel(form)}</Label>
                    <Textarea id={`review-text-${id}-${form}`} rows={2} value={fields[form] ?? ''}
                      onChange={(event) => setFields((held) => ({ ...held, [form]: event.target.value }))} />
                  </div>
                ))}
              </fieldset>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor={`review-reason-${id}`} className={SECTION}>{t(($) => $.shared.corrections.review.reason)}</Label>
            <Input id={`review-reason-${id}`} value={reason} disabled={decided} maxLength={500}
              onChange={(event) => setReason(event.target.value)} />
            <div data-reasons className="flex flex-wrap gap-2">
              {reasons.map((ready) => (
                <Button key={ready} type="button" size="xs" variant="outline" disabled={decided} onClick={() => setReason(ready)}>
                  {ready}
                </Button>
              ))}
            </div>
            <p className="text-meta text-muted-foreground">{t(($) => $.shared.corrections.review.reasonHint)}</p>
          </div>

          {access.error && !access.step && <p role="alert" className="text-label text-destructive">{access.error}</p>}
        </div>
      </ScrollArea>

      {/* The outcome line keeps its height, so the actions under it never move. */}
      <div className="flex-shrink-0 space-y-2 border-t p-3">
        <div data-outcome className="flex min-h-7 items-center text-label">{outcomeLine()}</div>
        <div data-actions className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" data-action="decline"
            disabled={!idle || item.corrections.length === 0 || reason.trim() === ''} onClick={declineAll}>
            {t(($) => $.shared.corrections.review.declineAll)}
          </Button>
          {confirmable ? (
            <Button type="button" variant="outline" data-action="confirm" disabled={!idle} onClick={confirm}>
              {t(($) => $.shared.corrections.review.confirm)}
            </Button>
          ) : (
            <Tip tip={confirmBlocked} labelsChild={false}>
              <Button type="button" variant="outline" data-action="confirm" aria-disabled className="cursor-not-allowed opacity-50">
                {t(($) => $.shared.corrections.review.confirm)}
              </Button>
            </Tip>
          )}
          <Button type="button" className="ml-auto" data-action="accept" disabled={!idle || empty || ownUnchanged} onClick={accept}>
            {t(($) => $.shared.corrections.review.accept)}
          </Button>
        </div>
      </div>

      {/* Covers the pane, so the steps change nothing under them. */}
      {access.step && (
        <div className="absolute inset-0 z-10 bg-card">
          <ScrollArea className="h-full">
            <div className="p-4"><CorrectionAccessStep access={access} /></div>
          </ScrollArea>
        </div>
      )}

      <FlagDialog
        language={language}
        person={flagging}
        onClose={() => setFlagging(null)}
        onFlagged={(person) => onFlagged(flagKey(language, person.id))}
      />
    </div>
  );
}
