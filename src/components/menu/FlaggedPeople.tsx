import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatServerDate } from '@/lib/serverDate';
import { useMountedRef } from '@/lib/useMountedRef';
import CorrectionService from '@/services/CorrectionService';
import type { FlaggedPerson } from '@/types';
import { messageOf } from '@/components/corrections/correctionAccess';
import { CorrectionEntryText, stringId } from '@/components/corrections/CorrectionEntryText';
import { StatusBadge } from '@/components/corrections/MyCorrections';

/** A step staff confirms first. */
type Pending = { kind: 'block' | 'clear'; person: FlaggedPerson };

/** One look for a card's section headings. */
const SECTION = 'text-meta font-medium uppercase tracking-wide text-muted-foreground';

/** The flagged people, then every blocked person with no flag left, so Unblock stays in reach. */
async function readPeople(): Promise<FlaggedPerson[]> {
  const [flagged, blocked] = await Promise.all([CorrectionService.flagged(), CorrectionService.blocks()]);
  const listed = new Set(flagged.map((person) => person.user.id));
  const blockedOnly = blocked
    .filter((row) => !listed.has(row.user.id))
    .map(({ user, blockedBy, blockedAt }): FlaggedPerson => ({ user, block: { blockedBy, blockedAt }, flags: [], corrections: [] }));
  return [...flagged, ...blockedOnly];
}

/** Each flagged person with their flags and corrections, and the block, unblock and clear actions. Staff only. */
export function FlaggedPeople({ active }: { active: boolean }) {
  const { t } = useTranslation('shared');
  const mounted = useMountedRef();
  const [people, setPeople] = useState<FlaggedPerson[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const list = await readPeople();
      if (mounted.current) setPeople(list);
    } catch (failure) {
      if (mounted.current) setError(messageOf(failure));
    }
  }, [mounted]);

  useEffect(() => { if (active) void load(); }, [active, load]);

  const change = async (call: () => Promise<void>) => {
    setWorking(true);
    setError(null);
    try {
      await call();
      if (!mounted.current) return;
      const list = await readPeople();
      if (mounted.current) setPeople(list);
    } catch (failure) {
      if (mounted.current) setError(messageOf(failure));
    } finally {
      if (mounted.current) setWorking(false);
    }
  };

  const confirm = () => {
    if (!pending) return;
    const { kind, person } = pending;
    setPending(null);
    void change(() => (kind === 'block' ? CorrectionService.block(person.user.id) : CorrectionService.clearFlags(person.user.id)));
  };

  const name = pending?.person.user.username ?? '';

  return (
    <section data-flagged-people className="space-y-3">
      <h3 className="text-title font-semibold">{t(($) => $.shared.corrections.flagged.title)}</h3>
      <p className="text-label text-muted-foreground">{t(($) => $.shared.corrections.flagged.lead)}</p>
      <p role="alert" className="min-h-5 text-label text-destructive">{error ?? ''}</p>
      {people === null ? (
        !error && <p className="text-label text-muted-foreground">{t(($) => $.shared.corrections.loading)}</p>
      ) : people.length === 0 ? (
        <p className="text-label text-muted-foreground">{t(($) => $.shared.corrections.flagged.none)}</p>
      ) : (
        <ul className="space-y-3">
          {people.map((person) => (
            <li key={person.user.id} data-person={person.user.username} className="space-y-3 rounded-md border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-label font-medium">{person.user.username}</span>
                {person.block && (
                  <Badge variant="destructive" data-blocked>
                    {t(($) => $.shared.corrections.flagged.blocked, { date: formatServerDate(person.block.blockedAt) })}
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {person.block ? (
                  <Button type="button" size="xs" variant="outline" disabled={working}
                    onClick={() => void change(() => CorrectionService.unblock(person.user.id))}>
                    {t(($) => $.shared.corrections.flagged.unblock)}
                  </Button>
                ) : (
                  <Button type="button" size="xs" variant="destructive" disabled={working} onClick={() => setPending({ kind: 'block', person })}>
                    {t(($) => $.shared.corrections.flagged.block)}
                  </Button>
                )}
                {person.flags.length > 0 && (
                  <Button type="button" size="xs" variant="outline" disabled={working} onClick={() => setPending({ kind: 'clear', person })}>
                    {t(($) => $.shared.corrections.flagged.clear)}
                  </Button>
                )}
              </div>

              {person.flags.length > 0 && (
                <div className="space-y-1">
                  <h4 className={SECTION}>{t(($) => $.shared.corrections.flagged.flags)}</h4>
                  <ul className="space-y-1">
                    {person.flags.map((flag) => {
                      const values = { language: flag.language, date: formatServerDate(flag.updatedAt) };
                      return (
                        <li key={flag.id} data-flag-id={flag.id} className="text-label">
                          <span className="text-meta text-muted-foreground">
                            {flag.flaggedBy
                              ? t(($) => $.shared.corrections.flagged.flaggedBy, { ...values, name: flag.flaggedBy.username })
                              : t(($) => $.shared.corrections.flagged.flaggedByGone, values)}
                          </span>
                          {flag.note && <span className="block break-words">{flag.note}</span>}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {person.corrections.length > 0 && (
              <div className="space-y-1">
                <h4 className={SECTION}>{t(($) => $.shared.corrections.flagged.corrections)}</h4>
                <ul className="divide-y rounded-md border">
                  {person.corrections.map((correction) => (
                    <li key={correction.id} data-correction-id={correction.id} className="flex items-start gap-3 px-3 py-2">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <CorrectionEntryText entry={correction.proposed} className="text-label" />
                        <code className="block truncate text-meta text-muted-foreground">{correction.language} · {stringId(correction)}</code>
                        {correction.note && (
                          <span className="block text-meta text-muted-foreground">
                            {t(($) => $.shared.corrections.review.note, { note: correction.note })}
                          </span>
                        )}
                      </div>
                      <StatusBadge status={correction.status} />
                    </li>
                  ))}
                </ul>
              </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        title={pending?.kind === 'clear'
          ? t(($) => $.shared.corrections.flagged.clearTitle, { name })
          : t(($) => $.shared.corrections.flagged.blockTitle, { name })}
        description={pending?.kind === 'clear'
          ? t(($) => $.shared.corrections.flagged.clearBody, { name })
          : t(($) => $.shared.corrections.flagged.blockBody, { name })}
        confirmLabel={pending?.kind === 'clear'
          ? t(($) => $.shared.corrections.flagged.clear)
          : t(($) => $.shared.corrections.flagged.block)}
        destructive
        onConfirm={confirm}
      />
    </section>
  );
}
