import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { SearchField } from '@/components/ui/search-field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatServerDate } from '@/lib/serverDate';
import { useMountedRef } from '@/lib/useMountedRef';
import CorrectionService from '@/services/CorrectionService';
import type { CorrectionAccount, ReviewerRow, TranslationLanguage } from '@/types';
import { messageOf } from '@/components/corrections/correctionAccess';
import { FlaggedPeople } from '@/components/menu/FlaggedPeople';

/** How long the account search waits after the last key. */
export const ACCOUNT_SEARCH_DELAY_MS = 300;

/** Who reviews each language, with the give and remove actions. Staff only; the server refuses anyone else. */
export function ReviewersTab({ active }: { active: boolean }) {
  const { t } = useTranslation('shared');
  const mounted = useMountedRef();
  const [rows, setRows] = useState<ReviewerRow[] | null>(null);
  const [languages, setLanguages] = useState<TranslationLanguage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<CorrectionAccount[]>([]);
  const [account, setAccount] = useState<CorrectionAccount | null>(null);
  const [language, setLanguage] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [list, all] = await Promise.all([CorrectionService.reviewers(), CorrectionService.languages()]);
      if (!mounted.current) return;
      setRows(list);
      setLanguages(all);
      setLanguage((held) => held ?? all.find((item) => item.source)?.language ?? all[0]?.language ?? null);
    } catch (failure) {
      if (mounted.current) setError(messageOf(failure));
    }
  }, [mounted]);

  useEffect(() => { if (active) void load(); }, [active, load]);

  // The account search asks the server once the typing stops.
  useEffect(() => {
    const term = search.trim();
    if (!term) {
      setFound([]);
      return;
    }
    let current = true;
    const timer = setTimeout(() => {
      CorrectionService.findAccounts(term).then(
        (accounts) => { if (current && mounted.current) setFound(accounts); },
        (failure: unknown) => { if (current && mounted.current) setError(messageOf(failure)); },
      );
    }, ACCOUNT_SEARCH_DELAY_MS);
    return () => { current = false; clearTimeout(timer); };
  }, [search, mounted]);

  const change = async (call: () => Promise<unknown>) => {
    setWorking(true);
    setError(null);
    try {
      await call();
      if (!mounted.current) return;
      const list = await CorrectionService.reviewers();
      if (mounted.current) setRows(list);
    } catch (failure) {
      if (mounted.current) setError(messageOf(failure));
    } finally {
      if (mounted.current) setWorking(false);
    }
  };

  const give = () => {
    if (!account || !language) return;
    void change(async () => {
      await CorrectionService.giveReviewer(language, account.id);
      if (!mounted.current) return;
      setAccount(null);
      setSearch('');
    });
  };

  const remove = (row: ReviewerRow) => void change(() => CorrectionService.removeReviewer(row.language, row.user.id));

  const languagesHeld = [...new Set((rows ?? []).map((row) => row.language))];

  return (
    <div data-reviewers-tab className="space-y-6 p-1">
      <section className="space-y-3">
        <h3 className="text-title font-semibold">{t(($) => $.shared.corrections.reviewers.addTitle)}</h3>
        <p className="text-label text-muted-foreground">{t(($) => $.shared.corrections.reviewers.addLead)}</p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1 space-y-1">
            <Label htmlFor="reviewers-account">{t(($) => $.shared.corrections.reviewers.account)}</Label>
            <SearchField
              id="reviewers-account"
              value={search}
              onChange={(value) => { setSearch(value); setAccount(null); }}
              placeholder={t(($) => $.shared.corrections.reviewers.accountSearch)}
            />
          </div>
          <div className="space-y-1">
            <Label id="reviewers-language">{t(($) => $.shared.corrections.filter.language)}</Label>
            <Select value={language ?? ''} onValueChange={setLanguage}>
              <SelectTrigger className="w-32" aria-labelledby="reviewers-language"><SelectValue /></SelectTrigger>
              <SelectContent>
                {languages.map((item) => <SelectItem key={item.language} value={item.language}>{item.language}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button type="button" disabled={!account || !language || working} onClick={give}>
            {t(($) => $.shared.corrections.reviewers.add)}
          </Button>
        </div>
        {/* Holds its height while empty, so the list below never moves. */}
        <ul data-found aria-label={t(($) => $.shared.corrections.reviewers.found)} className="flex min-h-8 flex-wrap gap-2">
          {found.map((candidate) => (
            <li key={candidate.id}>
              <Button
                type="button"
                size="xs"
                variant={account?.id === candidate.id ? 'default' : 'outline'}
                aria-pressed={account?.id === candidate.id}
                onClick={() => setAccount(candidate)}
              >
                {candidate.username}
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <p role="alert" className="min-h-5 text-label text-destructive">{error ?? ''}</p>

      <section className="space-y-3">
        <h3 className="text-title font-semibold">{t(($) => $.shared.corrections.reviewers.listTitle)}</h3>
        {rows === null ? (
          <p className="text-label text-muted-foreground">{t(($) => $.shared.corrections.loading)}</p>
        ) : rows.length === 0 ? (
          <p className="text-label text-muted-foreground">{t(($) => $.shared.corrections.reviewers.none)}</p>
        ) : (
          languagesHeld.map((held) => (
            <div key={held} data-language={held} className="space-y-1">
              <h4 className="text-label font-medium">{held}</h4>
              <ul className="divide-y rounded-md border">
                {rows.filter((row) => row.language === held).map((row) => (
                  <li key={row.user.id} data-reviewer={row.user.username} className="flex items-center gap-3 px-3 py-2">
                    <Button type="button" size="xs" variant="outline" disabled={working} onClick={() => remove(row)}>
                      {t(($) => $.shared.corrections.reviewers.remove)}
                    </Button>
                    <span className="min-w-0 flex-1 truncate text-label">{row.user.username}</span>
                    <span className="shrink-0 text-meta text-muted-foreground">
                      {row.grantedBy
                        ? t(($) => $.shared.corrections.reviewers.addedBy, { name: row.grantedBy.username, date: formatServerDate(row.grantedAt) })
                        : t(($) => $.shared.corrections.reviewers.added, { date: formatServerDate(row.grantedAt) })}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      <FlaggedPeople active={active} />
    </div>
  );
}
