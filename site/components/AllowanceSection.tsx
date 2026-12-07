import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PATREON_PAGE_URL } from '@/components/PatreonSection';
import { hostedUnconfirmedReason } from '@/lib/hostedAi/unconfirmedCopy';
import { formatResetTime } from '@/lib/resetTime';
import { useTierName } from '@/lib/tierNames';
import { useMountedRef } from '@/lib/useMountedRef';
import { fetchHostedAllowance, type HostedAllowance } from '@/services/HostedStateService';

/** `undefined` while the read is out, `null` when it failed. */
type Reading = HostedAllowance | null | undefined;

function PatreonLink({ children }: { children: string }) {
  return (
    <a
      href={PATREON_PAGE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="text-label text-primary underline underline-offset-2"
    >
      {children}
    </a>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Figures({ reading, reset }: { reading: HostedAllowance; reset: string | null }) {
  const { t } = useTranslation('site');
  const tierNameOf = useTierName();

  return (
    <dl className="space-y-1 text-body">
      {reading.tier && <Row label={t(($) => $.site.allowance.support)} value={tierNameOf(reading.tier)} />}
      {reading.percentUsed !== null && <Row label={t(($) => $.site.allowance.used)} value={t(($) => $.site.allowance.percent, { percent: reading.percentUsed })} />}
      {reading.turnsLeft !== null && <Row label={t(($) => $.site.allowance.turnsLeft)} value={t(($) => $.site.allowance.turnsAbout, { turns: reading.turnsLeft })} />}
      {reset && <Row label={t(($) => $.site.allowance.resets)} value={reset} />}
    </dl>
  );
}

/**
 * The reader's Formamorph AI allowance: tier, percent used, about how many turns are left and the local reset time.
 *
 * It reads the server's hosted state once. It writes nothing and shows no dollar amounts.
 */
export function AllowanceSection() {
  const { t } = useTranslation('site');
  const mounted = useMountedRef();
  const [reading, setReading] = useState<Reading>(undefined);

  useEffect(() => {
    fetchHostedAllowance().then(
      (next) => { if (mounted.current) setReading(next); },
      () => { if (mounted.current) setReading(null); },
    );
  }, [mounted]);

  if (reading === undefined) return <p className="text-helper text-muted-foreground">{t(($) => $.site.allowance.reading)}</p>;
  if (reading === null) {
    return <p className="text-helper text-muted-foreground">{t(($) => $.site.allowance.failed)}</p>;
  }

  const reset = formatResetTime(reading.resetAt);

  switch (reading.state) {
    case 'locked':
      return (
        <div className="space-y-2">
          <p className="text-helper text-muted-foreground">
            {t(($) => $.site.allowance.locked)}
          </p>
          <PatreonLink>{t(($) => $.site.allowance.supportOnPatreon)}</PatreonLink>
        </div>
      );
    case 'age-gate':
      return <p className="text-helper text-muted-foreground">{t(($) => $.site.allowance.ageGate)}</p>;
    case 'paused':
      // A day paused by the spend ceiling keeps the figures; a pause for want of a model has none.
      return (
        <div className="space-y-2">
          <p className="text-helper text-muted-foreground">{t(($) => $.site.allowance.paused)}</p>
          {reading.percentUsed !== null && <Figures reading={reading} reset={reset} />}
        </div>
      );
    case 'unconfirmed':
      return (
        <div className="space-y-2">
          <p className="text-helper text-muted-foreground">{hostedUnconfirmedReason()}</p>
          <Figures reading={reading} reset={null} />
        </div>
      );
    case 'exhausted':
      return (
        <div className="space-y-2">
          <p className="text-helper text-muted-foreground">
            {reset
              ? t(($) => $.site.allowance.exhaustedReset, { reset })
              : t(($) => $.site.allowance.exhausted)}
          </p>
          <PatreonLink>{t(($) => $.site.allowance.supportOnPatreon)}</PatreonLink>
        </div>
      );
    default:
      return <Figures reading={reading} reset={reset} />;
  }
}
