import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import { groupOf, idOf, type PickCandidate } from '@/lib/correctionPick/catalogIndex';
import type { CorrectionEntry } from '@/types';
import { useCorrectionAccess, type CorrectionAccessOptions } from '@/components/corrections/correctionAccess';
import { CorrectionAccessStep } from '@/components/corrections/CorrectionAccessStep';
import { CorrectionEntryText } from '@/components/corrections/CorrectionEntryText';
import { CorrectionOutcome } from '@/components/corrections/CorrectionOutcome';
import { OtherCorrectionsList } from '@/components/corrections/OtherCorrectionsList';
import { pluralFormsOf, useFormLabel } from '@/components/corrections/pluralForms';
import { useStringCorrection } from '@/components/corrections/useStringCorrection';

interface CorrectionPickDialogProps extends CorrectionAccessOptions {
  /** The strings the picked text fits; null closes the dialog. */
  candidates: PickCandidate[] | null;
  language: string;
  onClose: () => void;
}

const SECTION = 'block text-meta font-medium uppercase tracking-wide text-muted-foreground';
const BOX = 'rounded-md border bg-muted/40 px-3 py-2 text-label';

/** Where the person names the key they meant, when the text fits several. Nothing loads before the choice. */
function CandidateChoice({ candidates, onChoose }: { candidates: PickCandidate[]; onChoose: (candidate: PickCandidate) => void }) {
  const { t } = useTranslation('shared');
  return (
    <div className="space-y-3">
      <p className="text-label">{t(($) => $.shared.corrections.pick.choose)}</p>
      <ul className="space-y-2">
        {candidates.map((candidate) => (
          <li key={idOf(candidate)}>
            <button
              type="button"
              data-candidate={idOf(candidate)}
              className="w-full rounded-md border px-3 py-2 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              onClick={() => onChoose(candidate)}
            >
              <span className="block text-label font-medium">{groupOf(candidate)}</span>
              <code className="block truncate text-meta text-muted-foreground">{idOf(candidate)}</code>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One string: its English and shown text on one side, other people's corrections and the person's own text on the other. */
function CorrectionPane({ candidate, language, accessOptions }: { candidate: PickCandidate; language: string; accessOptions: CorrectionAccessOptions }) {
  const { t } = useTranslation('shared');
  const formLabel = useFormLabel();
  const access = useCorrectionAccess(accessOptions);
  const { detail, loadError, load, outcome, sending, votingId, send, vote } = useStringCorrection({
    language, namespace: candidate.namespace, key: candidate.key, access,
  });
  const english = detail?.english ?? candidate.english;
  const current = detail?.current ?? candidate.current;
  const forms = useMemo(() => (english.forms === undefined ? null : pluralFormsOf(language, english)), [language, english]);
  const starting = useMemo(
    () => (forms === null ? { text: current.text ?? '' } : Object.fromEntries(forms.map((form) => [form, current.forms?.[form] ?? '']))),
    [forms, current],
  );
  const [own, setOwn] = useState(false);
  const [text, setText] = useState<Record<string, string>>(starting);
  const [note, setNote] = useState('');
  // The server's text replaces the screen's once it arrives, until the person types.
  const [typed, setTyped] = useState(false);
  useEffect(() => { if (!typed) setText(starting); }, [starting, typed]);

  const proposed = (): CorrectionEntry =>
    forms === null ? { text: text.text ?? '' } : { forms: Object.fromEntries(forms.map((form) => [form, text[form] ?? ''])) };
  const unchanged = Object.keys(starting).every((key) => (text[key] ?? '').trim() === starting[key].trim())
    || Object.values(text).every((value) => value.trim() === '');
  const corrections = detail?.corrections ?? [];
  const terms = detail?.terms ?? [];
  const stepRef = useRef<HTMLDivElement>(null);
  const stepKind = access.step?.kind;
  // A narrow screen stacks the pane, so Send sits below the step's start; each new step comes into view.
  useEffect(() => { if (stepKind) stepRef.current?.scrollIntoView({ block: 'start' }); }, [stepKind]);
  const id = idOf(candidate);
  const edit = (form: string, value: string) => {
    setTyped(true);
    setText((held) => ({ ...held, [form]: value }));
  };
  const editText = (value: string) => {
    setTyped(true);
    setText((held) => ({ ...held, text: value }));
  };

  return (
    <div data-correction-pane={id} className="relative grid gap-4 sm:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <div>
          <span className="block text-label font-medium">{groupOf(candidate)}</span>
          <code className="block truncate text-meta text-muted-foreground">{id}</code>
        </div>
        <div className="space-y-1">
          <div className={SECTION}>{t(($) => $.shared.corrections.detail.english)}</div>
          <div data-english className={BOX}><CorrectionEntryText entry={english} /></div>
        </div>
        <div className="space-y-1">
          <div className={SECTION}>{t(($) => $.shared.corrections.pick.shownNow)}</div>
          <div data-shown className={BOX}><CorrectionEntryText entry={current} /></div>
        </div>
        {/* Two lines, kept when empty, so nothing below moves. */}
        <p data-terms className="min-h-5 text-meta text-muted-foreground">
          {terms.length > 0 && (
            <>{t(($) => $.shared.corrections.detail.terms)} {terms.map((term) => (term.translation ? `${term.english} → ${term.translation}` : term.english)).join(', ')}</>
          )}
        </p>
        <p data-accepted className="min-h-5 text-meta text-muted-foreground">
          {detail?.accepted && <>{t(($) => $.shared.corrections.detail.nextRelease)} <CorrectionEntryText entry={detail.accepted} /></>}
        </p>
      </div>

      <div className="min-w-0 space-y-3">
        <div className="text-label text-muted-foreground">
          {detail && corrections.length === 0 ? t(($) => $.shared.corrections.others.none) : t(($) => $.shared.corrections.pick.voteLead)}
        </div>
        <ScrollArea data-others className="h-40 rounded-md border">
          <div className="p-2">
            {loadError ? (
              <div className="flex items-center gap-2 text-label">
                <span role="alert" className="text-destructive">{loadError}</span>
                <Button type="button" size="xs" variant="outline" onClick={() => void load()}>{t(($) => $.shared.corrections.tryAgain)}</Button>
              </div>
            ) : detail ? (
              corrections.length > 0 && <OtherCorrectionsList corrections={corrections} busyId={votingId} onVote={vote} />
            ) : (
              <p className="text-label text-muted-foreground">{t(($) => $.shared.corrections.loading)}</p>
            )}
          </div>
        </ScrollArea>

        <div data-own className="space-y-2">
          <div className="flex items-center gap-2">
            <Checkbox id={`own-${id}`} checked={own} onCheckedChange={(checked) => setOwn(checked === true)} />
            <Label htmlFor={`own-${id}`} className="text-label">{t(($) => $.shared.corrections.pick.writeOwn)}</Label>
          </div>
          {forms === null ? (
            <Textarea
              aria-label={t(($) => $.shared.corrections.detail.yourText)}
              rows={3}
              disabled={!own}
              value={text.text ?? ''}
              onChange={(event) => editText(event.target.value)}
              className="resize-none"
            />
          ) : (
            <fieldset disabled={!own} className="space-y-2">
              <legend className="sr-only">{t(($) => $.shared.corrections.detail.yourText)}</legend>
              {forms.map((form) => (
                <div key={form} className="space-y-1">
                  <Label htmlFor={`own-${id}-${form}`} className="text-meta text-muted-foreground">{formLabel(form)}</Label>
                  <Textarea id={`own-${id}-${form}`} rows={2} className="resize-none" value={text[form] ?? ''} onChange={(event) => edit(form, event.target.value)} />
                </div>
              ))}
            </fieldset>
          )}
          <Input
            aria-label={t(($) => $.shared.corrections.pick.note)}
            placeholder={t(($) => $.shared.corrections.pick.note)}
            disabled={!own}
            maxLength={500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" disabled={!own || unchanged || sending || access.busy} onClick={() => send(proposed(), note)}>
              {t(($) => $.shared.corrections.detail.send)}
            </Button>
            <div data-outcome className="min-h-9 min-w-0 flex-1 text-label">
              <CorrectionOutcome
                outcome={outcome}
                sending={sending}
                voting={votingId !== null}
                onReplace={(correctionId) => send(proposed(), note, correctionId)}
                onVote={(correctionId) => vote({ id: correctionId }, true)}
              />
            </div>
          </div>
        </div>
      </div>

      {access.error && !access.step && <p role="alert" className="text-label text-destructive sm:col-span-2">{access.error}</p>}

      {/* Covers the pane, so the steps change nothing under them. */}
      {access.step && (
        <div ref={stepRef} className="absolute inset-0 z-10 bg-background">
          <ScrollArea className="h-full">
            <div className="p-1"><CorrectionAccessStep access={access} /></div>
          </ScrollArea>
        </div>
      )}
    </div>
  );
}

/** The correction dialog a picked text opens: a choice when the text fits several keys, then vote first. */
export function CorrectionPickDialog({ candidates, language, onClose, onSignIn, privacyPromptElsewhere }: CorrectionPickDialogProps) {
  const { t } = useTranslation('shared');
  const onlyOne = (list: PickCandidate[] | null) => (list?.length === 1 ? list[0] : null);
  // Seeded, so one candidate never paints the choice list first.
  const [chosen, setChosen] = useState<PickCandidate | null>(() => onlyOne(candidates));
  useEffect(() => { setChosen(onlyOne(candidates)); }, [candidates]);
  const several = (candidates?.length ?? 0) > 1;

  return (
    <Dialog open={candidates !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent surface="correctionPick" data-correction-skip aria-describedby={undefined} className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Languages aria-hidden className="h-4 w-4" /> {t(($) => $.shared.corrections.pick.title)}
          </DialogTitle>
        </DialogHeader>
        {/* `min-w-0`: DialogContent is a grid, so a long row would widen it past its max width. */}
        <ScrollArea className="min-h-0 min-w-0 flex-1">
          {/* Padding keeps the focus rings inside the scroller's clip. */}
          <div className="p-1">
            {candidates && (chosen ? (
              <div className="min-w-0 space-y-3">
                {several && (
                  <Button type="button" variant="ghost" size="xs" className="-ml-2" onClick={() => setChosen(null)}>
                    <ChevronLeft aria-hidden className="h-4 w-4" /> {t(($) => $.shared.buttons.back)}
                  </Button>
                )}
                <CorrectionPane key={idOf(chosen)} candidate={chosen} language={language} accessOptions={{ onSignIn, privacyPromptElsewhere }} />
              </div>
            ) : (
              <CandidateChoice candidates={candidates} onChoose={setChosen} />
            ))}
          </div>
        </ScrollArea>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>{t(($) => $.shared.corrections.pick.done)}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
