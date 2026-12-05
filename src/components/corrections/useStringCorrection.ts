import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMountedRef } from '@/lib/useMountedRef';
import CorrectionService from '@/services/CorrectionService';
import type { CorrectionEntry, PublicCorrection, TranslationStringDetail } from '@/types';
import { codeOf, messageOf, paramsOf, type CorrectionAccess } from '@/components/corrections/correctionAccess';

/** What follows a send or a vote: an offer the person can take, or a sentence. */
export type SendOutcome =
  | { kind: 'sent' }
  | { kind: 'error'; message: string }
  | { kind: 'replace'; correctionId: string; votes: number; message: string }
  /** `withdrew`: a Replace withdrew the person's earlier correction before this refusal. */
  | { kind: 'vote'; correctionId: string; message: string; withdrew?: boolean };

interface StringCorrectionOptions {
  language: string;
  namespace: string;
  key: string;
  access: CorrectionAccess;
  /** Reports the string's pending count after each read. */
  onLoaded?: (detail: TranslationStringDetail) => void;
}

/** One string's detail, and the send, replace and vote actions on it, behind the access steps. */
export function useStringCorrection({ language, namespace, key, access, onLoaded }: StringCorrectionOptions) {
  const { t } = useTranslation('shared');
  const mounted = useMountedRef();
  const [detail, setDetail] = useState<TranslationStringDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<SendOutcome | null>(null);
  const [sending, setSending] = useState(false);
  const [votingId, setVotingId] = useState<string | null>(null);
  /** The earlier correction a Replace withdrew, until its send goes through. */
  const withdrawn = useRef<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const next = await CorrectionService.string(language, namespace, key, signal);
      if (!mounted.current || signal?.aborted) return;
      setDetail(next);
      setLoadError(null);
      onLoaded?.(next);
    } catch (error) {
      if (!mounted.current || signal?.aborted) return;
      setLoadError(messageOf(error));
    }
  }, [language, namespace, key, mounted, onLoaded]);

  useEffect(() => {
    const controller = new AbortController();
    setDetail(null);
    setLoadError(null);
    setOutcome(null);
    withdrawn.current = null;
    void load(controller.signal);
    return () => controller.abort();
    // A new string resets the state; `load` changes with it.
  }, [language, namespace, key]); // eslint-disable-line react-hooks/exhaustive-deps -- runs once per string, not per `load`

  const sendAction = (proposed: CorrectionEntry, note: string | undefined, replaceId?: string) => async () => {
    setSending(true);
    setOutcome(null);
    try {
      // A retry after a step skips the withdraw that already went through.
      if (replaceId && withdrawn.current !== replaceId) {
        await CorrectionService.withdraw(replaceId);
        withdrawn.current = replaceId;
        // The list drops the withdrawn correction even when a step then stops the send.
        void load();
      }
      await CorrectionService.send({ language, namespace, key, proposed, ...(note?.trim() ? { note: note.trim() } : {}) });
      withdrawn.current = null;
      if (!mounted.current) return;
      setOutcome({ kind: 'sent' });
      await load();
    } finally {
      if (mounted.current) setSending(false);
    }
  };

  const refused = (error: unknown) => {
    // A Replace that withdrew the earlier correction says so beside any refusal; the field keeps the text.
    const withdrew = withdrawn.current !== null;
    withdrawn.current = null;
    const failed = (message: string): SendOutcome => ({
      kind: 'error',
      message: withdrew ? t(($) => $.shared.corrections.detail.replaceFailed, { reason: message }) : message,
    });
    const message = messageOf(error);
    const params = paramsOf(error);
    const correctionId = typeof params.correctionId === 'string' ? params.correctionId : null;
    const code = codeOf(error);
    if (code === 'CORRECTION_ALREADY_PENDING' && correctionId) {
      const mine = detail?.corrections.find((correction) => correction.id === correctionId);
      setOutcome({ kind: 'replace', correctionId, votes: mine?.votes ?? 0, message });
    } else if (code === 'CORRECTION_DUPLICATE' && correctionId && detail?.corrections.some((item) => item.id === correctionId)) {
      setOutcome({ kind: 'vote', correctionId, message, withdrew });
    } else if (code === 'CORRECTION_DUPLICATE') {
      // The same text is already accepted, so there is nothing to vote for.
      setOutcome(failed(t(($) => $.shared.corrections.detail.alreadyAccepted)));
    } else {
      setOutcome(failed(message));
    }
  };

  /** Sends `proposed`; `replaceId` withdraws the person's earlier correction first. */
  const send = (proposed: CorrectionEntry, note?: string, replaceId?: string) => {
    // A send that replaces nothing starts clean, whatever an earlier stopped Replace left.
    if (!replaceId) withdrawn.current = null;
    access.run('send', sendAction(proposed, note, replaceId), refused);
  };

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

  return { detail, loadError, load, outcome, sending, votingId, send, vote };
}
