import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ListDetailBack } from '@/components/ui/list-detail';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import { Tip } from '@/components/ui/tooltip';
import { useMountedRef } from '@/lib/useMountedRef';
import { cn } from '@/lib/utils';
import CorrectionService from '@/services/CorrectionService';
import type { CorrectionEntry, PublicCorrection, TranslationStringDetail, TranslationStringRow } from '@/types';
import { codeOf, messageOf, paramsOf, type CorrectionAccess } from '@/components/corrections/correctionAccess';
import { CorrectionAccessStep } from '@/components/corrections/CorrectionAccessStep';
import { CorrectionEntryText, stringId } from '@/components/corrections/CorrectionEntryText';
import { CorrectionStateBadge } from '@/components/corrections/CorrectionStateBadge';
import { OtherCorrectionsList } from '@/components/corrections/OtherCorrectionsList';
import { pluralFormsOf, useFormLabel } from '@/components/corrections/pluralForms';

interface StringDetailProps {
  language: string;
  /** The source language, which has no state and no separate English line. */
  source: boolean;
  row: TranslationStringRow;
  access: CorrectionAccess;
  /** Reports the string's pending count after a change. */
  onPendingChange?: (row: TranslationStringRow, pending: number) => void;
}

/** One look for the pane's three section headings. */
const SECTION = cn('block text-meta font-medium uppercase tracking-wide text-muted-foreground');

/** What follows a refused send: an offer the person can take, or a sentence. */
type SendOutcome =
  | { kind: 'sent' }
  | { kind: 'error'; message: string }
  | { kind: 'replace'; correctionId: string; votes: number; message: string }
  | { kind: 'vote'; correctionId: string; message: string };

/** The text a field starts from: the shown text, or empty when the language has none. */
function startingText(row: TranslationStringRow, forms: string[] | null): Record<string, string> {
  const current = row.current;
  if (forms === null) return { text: current?.text ?? '' };
  return Object.fromEntries(forms.map((form) => [form, current?.forms?.[form] ?? '']));
}

const sameText = (a: Record<string, string>, b: Record<string, string>) =>
  Object.keys(a).every((key) => a[key].trim() === (b[key] ?? '').trim());

/** One string: its English, the person's field, other people's corrections, and Send. One layout whatever it holds. */
export function StringDetail({ language, source, row, access, onPendingChange }: StringDetailProps) {
  const { t } = useTranslation('shared');
  const formLabel = useFormLabel();
  const mounted = useMountedRef();
  const forms = useMemo(
    () => (row.english.forms === undefined ? null : pluralFormsOf(language, row.english)),
    [language, row.english],
  );
  const [detail, setDetail] = useState<TranslationStringDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState(() => startingText(row, forms));
  const [outcome, setOutcome] = useState<SendOutcome | null>(null);
  const [sending, setSending] = useState(false);
  const [votingId, setVotingId] = useState<string | null>(null);

  const id = stringId(row);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const next = await CorrectionService.string(language, row.namespace, row.key, signal);
      if (!mounted.current || signal?.aborted) return;
      setDetail(next);
      setLoadError(null);
      onPendingChange?.(row, next.corrections.length);
    } catch (error) {
      if (!mounted.current || signal?.aborted) return;
      setLoadError(messageOf(error));
    }
  }, [language, row, mounted, onPendingChange]);

  useEffect(() => {
    const controller = new AbortController();
    setDetail(null);
    setLoadError(null);
    setOutcome(null);
    setText(startingText(row, forms));
    void load(controller.signal);
    return () => controller.abort();
    // A new string resets the pane; `load` changes with it.
  }, [id, language]); // eslint-disable-line react-hooks/exhaustive-deps -- runs once per string, not per `load`

  const proposed = (): CorrectionEntry =>
    forms === null ? { text: text.text } : { forms: Object.fromEntries(forms.map((form) => [form, text[form]])) };

  const unchanged = sameText(text, startingText(row, forms)) || Object.values(text).every((value) => value.trim() === '');

  const sendAction = (replaceId?: string) => async () => {
    setSending(true);
    setOutcome(null);
    try {
      if (replaceId) await CorrectionService.withdraw(replaceId);
      await CorrectionService.send({ language, namespace: row.namespace, key: row.key, proposed: proposed() });
      if (!mounted.current) return;
      setOutcome({ kind: 'sent' });
      await load();
    } finally {
      if (mounted.current) setSending(false);
    }
  };

  const refused = (error: unknown) => {
    const message = messageOf(error);
    const params = paramsOf(error);
    const correctionId = typeof params.correctionId === 'string' ? params.correctionId : null;
    const code = codeOf(error);
    if (code === 'CORRECTION_ALREADY_PENDING' && correctionId) {
      const mine = detail?.corrections.find((correction) => correction.id === correctionId);
      setOutcome({ kind: 'replace', correctionId, votes: mine?.votes ?? 0, message });
    } else if (code === 'CORRECTION_DUPLICATE' && correctionId && detail?.corrections.some((item) => item.id === correctionId)) {
      setOutcome({ kind: 'vote', correctionId, message });
    } else if (code === 'CORRECTION_DUPLICATE') {
      // The same text is already accepted, so there is nothing to vote for.
      setOutcome({ kind: 'error', message: t(($) => $.shared.corrections.detail.alreadyAccepted) });
    } else {
      setOutcome({ kind: 'error', message });
    }
  };

  const send = () => access.run('send', sendAction(), refused);
  const replace = (correctionId: string) => access.run('send', sendAction(correctionId), refused);

  const vote = (correction: Pick<PublicCorrection, 'id'>, voted: boolean) => {
    access.run('vote', async () => {
      setVotingId(correction.id);
      try {
        const result = await CorrectionService.vote(correction.id, voted);
        if (!mounted.current) return;
        setDetail((held) => held && {
          ...held,
          corrections: held.corrections.map((item) => (item.id === result.id ? { ...item, votes: result.votes, voted: result.voted } : item)),
        });
        setOutcome((held) => (held?.kind === 'vote' ? null : held));
      } finally {
        if (mounted.current) setVotingId(null);
      }
    }, (error) => setOutcome({ kind: 'error', message: messageOf(error) }));
  };

  const outcomeLine = () => {
    if (!outcome) return null;
    if (outcome.kind === 'sent') return <span role="status">{t(($) => $.shared.corrections.detail.sent)}</span>;
    if (outcome.kind === 'error') return <span role="alert" className="text-destructive">{outcome.message}</span>;
    if (outcome.kind === 'replace') {
      return (
        <span role="alert" className="flex flex-wrap items-center gap-2">
          <span>
            {t(($) => $.shared.corrections.detail.alreadyPending)}
            {outcome.votes > 0 && <> {t(($) => $.shared.corrections.detail.votesStay, { count: outcome.votes })}</>}
          </span>
          <Button type="button" size="xs" variant="outline" disabled={sending} onClick={() => replace(outcome.correctionId)}>
            {t(($) => $.shared.corrections.detail.replace)}
          </Button>
        </span>
      );
    }
    return (
      <span role="alert" className="flex flex-wrap items-center gap-2">
        <span>{t(($) => $.shared.corrections.detail.duplicate)}</span>
        <Button type="button" size="xs" variant="outline" disabled={votingId !== null} onClick={() => vote({ id: outcome.correctionId }, true)}>
          {t(($) => $.shared.corrections.detail.voteForIt)}
        </Button>
      </span>
    );
  };

  const terms = detail?.terms ?? [];

  return (
    <div data-string-detail={id} className="relative flex min-h-full flex-col gap-4 p-4">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <ListDetailBack />
        <Tip tip={id}>
          <code tabIndex={0} className="min-w-0 flex-1 truncate text-meta text-muted-foreground">{id}</code>
        </Tip>
        {row.state && <CorrectionStateBadge state={row.state} />}
      </div>

      <div className="space-y-1">
        <div className={SECTION}>{t(($) => $.shared.corrections.detail.english)}</div>
        <div className="rounded-md border bg-muted/40 px-3 py-2 text-label"><CorrectionEntryText entry={row.english} /></div>
        {/* One line, kept when empty, so the pane below never moves. */}
        <p data-accepted className="min-h-5 text-meta text-muted-foreground">
          {detail?.accepted && <>{t(($) => $.shared.corrections.detail.nextRelease)} <CorrectionEntryText entry={detail.accepted} /></>}
        </p>
      </div>

      <div className="space-y-2">
        {forms === null ? (
          <>
            <Label htmlFor={`correction-${id}`} className={SECTION}>{t(($) => $.shared.corrections.detail.yourText)}</Label>
            <Textarea
              id={`correction-${id}`}
              rows={3}
              value={text.text}
              placeholder={source ? undefined : t(($) => $.shared.corrections.detail.notTranslated)}
              onChange={(event) => setText({ text: event.target.value })}
            />
          </>
        ) : (
          <fieldset className="space-y-2">
            <legend className={SECTION}>{t(($) => $.shared.corrections.detail.yourText)}</legend>
            {forms.map((form) => (
              <div key={form} className="space-y-1">
                <Label htmlFor={`correction-${id}-${form}`} className="text-meta text-muted-foreground">{formLabel(form)}</Label>
                <Textarea
                  id={`correction-${id}-${form}`}
                  rows={2}
                  value={text[form] ?? ''}
                  onChange={(event) => setText((held) => ({ ...held, [form]: event.target.value }))}
                />
              </div>
            ))}
          </fieldset>
        )}
        {/* One line, kept when empty, so the pane below never moves. */}
        <p data-terms className="min-h-5 text-meta text-muted-foreground">
          {terms.length > 0 && (
            <>{t(($) => $.shared.corrections.detail.terms)} {terms.map((term) => (term.translation ? `${term.english} → ${term.translation}` : term.english)).join(', ')}</>
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" disabled={unchanged || sending || access.busy} onClick={send}>
          {t(($) => $.shared.corrections.detail.send)}
        </Button>
        <div data-outcome className="min-h-9 min-w-0 flex-1 text-label">{outcomeLine()}</div>
      </div>

      <div className="space-y-2">
        <div className={SECTION}>{t(($) => $.shared.corrections.others.title)}</div>
        <ScrollArea data-others className="h-40 rounded-md border">
          <div className="p-2">
            {loadError ? (
              <div className="flex items-center gap-2 text-label">
                <span role="alert" className="text-destructive">{loadError}</span>
                <Button type="button" size="xs" variant="outline" onClick={() => void load()}>{t(($) => $.shared.corrections.tryAgain)}</Button>
              </div>
            ) : detail ? (
              <OtherCorrectionsList corrections={detail.corrections} busyId={votingId} onVote={vote} />
            ) : (
              <p className="text-label text-muted-foreground">{t(($) => $.shared.corrections.loading)}</p>
            )}
          </div>
        </ScrollArea>
      </div>

      {access.error && !access.step && <p role="alert" className="text-label text-destructive">{access.error}</p>}

      {/* Covers the pane, so the steps change nothing under them. */}
      {access.step && (
        <div className="absolute inset-0 z-10 bg-card">
          <ScrollArea className="h-full">
            <div className="p-4"><CorrectionAccessStep access={access} /></div>
          </ScrollArea>
        </div>
      )}
    </div>
  );
}
