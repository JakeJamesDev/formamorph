import { useEffect, useMemo, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { i18n } from "@/i18n/instance";
import { MessageSquarePlus } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PromptField from "@/components/prompt/PromptField";
import { APP_FEEDBACK_LINK_PLACE, FeedbackLinkContext } from "@/components/menu/FeedbackMarkdown";
import { FeedbackPreview } from "@/components/menu/FeedbackPreview";
import { FeedbackSuggestPlugin } from "@/components/menu/FeedbackSuggestPlugin";
import { plainVocabulary } from "@/lib/chipVocabulary";
import { useResetOnOpen } from "@/lib/useResetOnOpen";
import { useMountedRef } from "@/lib/useMountedRef";
import { FieldError, Meta } from "@/components/ui/typography";
import {
  clearFeedbackDraft, FEEDBACK_BODY_MAX, FEEDBACK_TITLE_MAX, hasDraftContent,
  loadFeedbackDraft, saveFeedbackDraft,
} from "@/lib/feedbackDraft";
import { collectDiagnostics, DIAGNOSTIC_LABELS, diagnosticLabel } from "@/lib/bugDiagnostics";
import { CATEGORY_OPTIONS, DEFAULT_CATEGORY, FEEDBACK_TYPE_LABELS, TAB_GRID_COLUMNS } from "@/lib/feedbackPresentation";
import { isStaff } from "@/lib/roles";
import { DetailedError } from "@/lib/errorDetails";
import { FeedbackThreadView } from "@/components/menu/FeedbackThreadView";
import { SimilarQuestions } from "@/components/menu/SimilarQuestions";
import AuthService from "@/services/AuthService";
import FeedbackService from "@/services/FeedbackService";
import {
  APP_FEEDBACK_CAPABILITIES, type FeedbackCapabilities, type FeedbackNotify,
} from "@/lib/feedbackCapabilities";
import { cn } from "@/lib/utils";
import type { BugDiagnostics, FeedbackCategory, FeedbackThread, FeedbackType } from "@/types";

/** What each branch asks for, in its own words. */
interface BranchCopy {
  description: string;
  /** Said where the Feedback window lists the reader's threads. */
  descriptionFollow: string;
  titlePlaceholder: string;
  bodyLabel: string;
  bodyPlaceholder: string;
  submit: string;
  sent: string;
  sentFollow: string;
}

const branchCopy = (type: FeedbackType): BranchCopy => {
  switch (type) {
    case 'bug': return {
      get description() { return i18n.t(($) => $.shared.feedback.dialog.bug.description); },
      get descriptionFollow() { return i18n.t(($) => $.shared.feedback.dialog.bug.descriptionFollow); },
      get titlePlaceholder() { return i18n.t(($) => $.shared.feedback.dialog.bug.titlePlaceholder); },
      get bodyLabel() { return i18n.t(($) => $.shared.feedback.dialog.bug.bodyLabel); },
      get bodyPlaceholder() { return i18n.t(($) => $.shared.feedback.dialog.bug.bodyPlaceholder); },
      get submit() { return i18n.t(($) => $.shared.feedback.dialog.bug.submit); },
      get sent() { return i18n.t(($) => $.shared.feedback.dialog.bug.sent); },
      get sentFollow() { return i18n.t(($) => $.shared.feedback.dialog.bug.sentFollow); },
    };
    case 'suggestion': return {
      get description() { return i18n.t(($) => $.shared.feedback.dialog.suggestion.description); },
      get descriptionFollow() { return i18n.t(($) => $.shared.feedback.dialog.suggestion.descriptionFollow); },
      get titlePlaceholder() { return i18n.t(($) => $.shared.feedback.dialog.suggestion.titlePlaceholder); },
      get bodyLabel() { return i18n.t(($) => $.shared.feedback.dialog.suggestion.bodyLabel); },
      get bodyPlaceholder() { return i18n.t(($) => $.shared.feedback.dialog.suggestion.bodyPlaceholder); },
      get submit() { return i18n.t(($) => $.shared.feedback.dialog.suggestion.submit); },
      get sent() { return i18n.t(($) => $.shared.feedback.dialog.suggestion.sent); },
      get sentFollow() { return i18n.t(($) => $.shared.feedback.dialog.suggestion.sentFollow); },
    };
    case 'question': return {
      get description() { return i18n.t(($) => $.shared.feedback.dialog.question.description); },
      get descriptionFollow() { return i18n.t(($) => $.shared.feedback.dialog.question.descriptionFollow); },
      get titlePlaceholder() { return i18n.t(($) => $.shared.feedback.dialog.question.titlePlaceholder); },
      get bodyLabel() { return i18n.t(($) => $.shared.feedback.dialog.question.bodyLabel); },
      get bodyPlaceholder() { return i18n.t(($) => $.shared.feedback.dialog.question.bodyPlaceholder); },
      get submit() { return i18n.t(($) => $.shared.feedback.dialog.question.submit); },
      get sent() { return i18n.t(($) => $.shared.feedback.dialog.question.sent); },
      get sentFollow() { return i18n.t(($) => $.shared.feedback.dialog.question.sentFollow); },
    };
  }
};

interface FeedbackDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Which branch to open on. Defaults to a bug report. */
  initialType?: FeedbackType;
  /** Called after something is filed, so a list showing the caller's own can pick it up. */
  onFiled?: (thread: FeedbackThread) => void;
  /** Opens a similar question somewhere else. The dialog then closes, and the draft stays stored. */
  onOpenThread?: (id: string, number: number) => void;
  /** Filled-in fields. Over an unsent draft the dialog asks first; a fill it takes becomes the draft. */
  initialTitle?: string;
  initialBody?: string;
  /** A thread number to open on instead of the form. Back then closes the dialog. */
  initialThread?: number;
  /** The control focus goes back to on close, for an opener that a dialog makes inert as it opens. */
  returnFocus?: HTMLElement | null;
  /** Reports each result to the reader. */
  notify: FeedbackNotify;
  /** What this surface may show and do; the app's full set when omitted. */
  capabilities?: FeedbackCapabilities;
}

/** An empty required field and what to say next to it. */
interface FieldNote {
  field: 'title' | 'body';
  text: string;
}

/** A fill that waits on the Replace-draft confirm. */
interface PendingFill {
  type: FeedbackType;
  title: string;
  body: string;
}

/** The reporter's diagnostics, shown before sending — nothing about them leaves silently. */
function DiagnosticsPanel({ diagnostics }: { diagnostics: BugDiagnostics }) {
  const { t } = useTranslation('shared');
  const rows = (Object.keys(DIAGNOSTIC_LABELS) as (keyof BugDiagnostics)[])
    .map((key) => [diagnosticLabel(key), diagnostics[key]] as const)
    .filter(([, value]) => Boolean(value));

  return (
    <div className="rounded-md border bg-muted/40 px-3 py-2 text-meta text-muted-foreground min-w-0">
      <p className="font-medium text-foreground">{t(($) => $.shared.feedback.dialog.sentWithReport)}</p>
      <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt>{label}</dt>
            <dd className="truncate text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1">{t(($) => $.shared.feedback.dialog.nothingElseIncluded)}</p>
    </div>
  );
}

/**
 * File a bug report, a suggestion or a question. Opened from the Feedback window's tabs, from in-game, and from
 * the app's feedback host.
 *
 * One dialog with a tab rather than two: the forms differ by a dropdown's contents and whether anything
 * about the machine goes with it, which is not two dialogs' worth of difference.
 */
export function FeedbackDialog({
  // eslint-disable-next-line no-restricted-syntax -- a feedback type id
  open, onOpenChange, initialType: requestedType = 'bug', onFiled, onOpenThread, initialTitle, initialBody, initialThread, returnFocus, notify,
  capabilities = APP_FEEDBACK_CAPABILITIES,
}: FeedbackDialogProps) {
  const { t } = useTranslation('shared');
  const { fileTypes } = capabilities;
  // A type this surface cannot file, asked for or left in a draft, falls back to the first it can.
  const fileable = (wanted: FeedbackType) => (fileTypes.includes(wanted) ? wanted : fileTypes[0]);
  const initialType = fileable(requestedType);
  const [type, setType] = useState<FeedbackType>(initialType);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<FeedbackCategory>(DEFAULT_CATEGORY[initialType]);
  const [body, setBody] = useState('');
  const [isSending, setIsSending] = useState(false);
  // Set when this opening started from stored writing rather than a blank form, so the dialog can say so.
  const [restored, setRestored] = useState(false);
  // A similar question opened over the form; the form stays mounted underneath with the draft.
  const [openThreadId, setOpenThreadId] = useState<string | null>(null);
  const [similarRefresh, setSimilarRefresh] = useState(0);
  const [sendError, setSendError] = useState<string | null>(null);
  // An empty required field, said next to it where the surface shows notes inline.
  const [fieldNote, setFieldNote] = useState<FieldNote | null>(null);
  const mounted = useMountedRef();

  // No chip family: this is prose, and an authored world's placeholders mean nothing here.
  const plainVocab = useMemo(() => plainVocabulary(), []);
  // Read once per opening: the build and platform cannot change while the dialog is up.
  const [diagnostics, setDiagnostics] = useState<BugDiagnostics>({});

  // Muted once the report is away, so the mirror below can't re-save what was just sent.
  const filedRef = useRef(false);

  // A fill that arrived over unsent writing, while the Replace-draft confirm asks.
  const [pendingFill, setPendingFill] = useState<PendingFill | null>(null);

  const showForm = (next: PendingFill & { category?: FeedbackCategory }, fromDraft: boolean) => {
    const nextType = fileable(next.type);
    setType(nextType);
    setTitle(next.title);
    // A stored category from an older build's list would be refused by the server, so it's only taken
    // when the live options still offer it.
    const known = CATEGORY_OPTIONS[nextType].some((option) => option.value === next.category);
    setCategory(known && next.category ? next.category : DEFAULT_CATEGORY[nextType]);
    setBody(next.body);
    setRestored(fromDraft);
  };

  // An unsent report outranks the caller's requested branch: it opens on whatever was being written,
  // announced and one click from gone, rather than the writing being silently dropped. A fill over it asks first.
  useResetOnOpen(open, () => {
    const fill = initialTitle !== undefined || initialBody !== undefined
      ? { type: initialType, title: initialTitle ?? '', body: initialBody ?? '' }
      : null;
    const draft = loadFeedbackDraft();
    if (draft) showForm(draft, true);
    else showForm(fill ?? { type: initialType, title: '', body: '' }, false);
    const same = draft && fill && draft.type === fill.type && draft.title === fill.title && draft.body === fill.body;
    setPendingFill(draft && !same ? fill : null);
    setIsSending(false);
    setSendError(null);
    setFieldNote(null);
    setOpenThreadId(initialThread === undefined ? null : String(initialThread));
    filedRef.current = false;
    setDiagnostics(collectDiagnostics());
  });

  // The mirror below saves the fill in the draft's place.
  const replaceDraft = () => {
    if (pendingFill) showForm(pendingFill, false);
    setPendingFill(null);
  };

  // Mirror the form to storage as it's written, so closing the dialog — or reloading to reproduce the bug
  // being reported — costs nothing. Only while open: the reset above would otherwise write back its blanks.
  useEffect(() => {
    if (open && !filedRef.current) saveFeedbackDraft({ type, title, category, body });
  }, [open, type, title, category, body]);

  const discardDraft = () => {
    clearFeedbackDraft();
    setTitle('');
    setCategory(DEFAULT_CATEGORY[type]);
    setBody('');
    setRestored(false);
  };

  /** Switching branch keeps what has been written but resets the category — the two lists share no
   *  values a draft could carry across, and a stale one would be refused by the server. */
  const switchType = (next: FeedbackType) => {
    setType(next);
    setCategory(DEFAULT_CATEGORY[next]);
  };

  const copy = branchCopy(type);

  const submit = async () => {
    const missing: FieldNote | null = !title.trim()
      ? { field: 'title', text: i18n.t(($) => $.shared.feedback.dialog.titleRequired) }
      : !body.trim() ? { field: 'body', text: i18n.t(($) => $.shared.feedback.dialog.descriptionRequired) } : null;
    if (missing) {
      if (capabilities.inlineNotes) setFieldNote(missing);
      else notify(missing.text, 'error');
      return;
    }

    setIsSending(true);
    setSendError(null);
    setFieldNote(null);
    try {
      const filed = await FeedbackService.file({ type, title: title.trim(), category, body: body.trim() });
      // Filed, so it is no longer unsent writing. The form itself is left alone — blanking it here would
      // show through the dialog's fade-out — and the mirror is muted so it can't write the sent text back.
      filedRef.current = true;
      clearFeedbackDraft();
      notify(capabilities.followThreads ? copy.sentFollow : copy.sent, 'success');
      onFiled?.(filed);
      onOpenChange(false);
    } catch (error) {
      const failure = i18n.t(($) => $.shared.feedback.dialog.sendFailed);
      // Inline surfaces say it once, in the form; a 401 goes to `notify` alone, which owns the session.
      const unauthorized = error instanceof DetailedError && error.status === 401;
      const inline = capabilities.inlineNotes && !unauthorized;
      // The app says it in the form too: a toast sits behind the dialog's overlay.
      if (mounted.current && (inline || !capabilities.inlineNotes)) {
        setSendError(error instanceof DetailedError && error.message ? error.message : failure);
      }
      if (!inline) notify(failure, 'error', error);
    } finally {
      if (mounted.current) setIsSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-[800px] max-h-[90dvh] flex flex-col"
        onCloseAutoFocus={(event) => {
          if (!returnFocus?.isConnected) return;
          event.preventDefault();
          returnFocus.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageSquarePlus className="h-4 w-4" /> {t(($) => $.shared.feedback.dialog.title)}
          </DialogTitle>
          <DialogDescription>
            {capabilities.followThreads ? copy.descriptionFollow : copy.description}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 min-h-0">
          {openThreadId && (
            <FeedbackThreadView
              threadId={openThreadId}
              isAdmin={isStaff(AuthService.getCurrentUser())}
              notify={notify}
              capabilities={capabilities}
              onBack={() => (initialThread === undefined ? setOpenThreadId(null) : onOpenChange(false))}
              onChanged={() => setSimilarRefresh((n) => n + 1)}
            />
          )}

          {/* Hidden, not unmounted, under an open thread: Back returns to the same draft and caret. */}
          <div className="space-y-4" hidden={openThreadId !== null}>
            {restored && (
              <Meta as="p" className="rounded-md border bg-muted/40 px-3 py-2">
                <Trans t={t} i18nKey={($) => $.shared.feedback.dialog.restoredDraft} components={{ strong: <strong /> }} />
              </Meta>
            )}

            <Tabs value={type} onValueChange={(value) => switchType(value as FeedbackType)}>
              <TabsList className={cn('grid w-full', TAB_GRID_COLUMNS[fileTypes.length])}>
                {fileTypes.map((value) => (
                  <TabsTrigger key={value} value={value}>{FEEDBACK_TYPE_LABELS[value].tab}</TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            <div className="space-y-2">
              <label htmlFor="feedbackTitle" className="text-label font-medium">{t(($) => $.shared.feedback.dialog.titleLabel)}</label>
              <Input
                id="feedbackTitle"
                value={title}
                maxLength={FEEDBACK_TITLE_MAX}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={copy.titlePlaceholder}
                aria-invalid={fieldNote?.field === 'title' || undefined}
                aria-describedby={fieldNote?.field === 'title' ? 'feedbackTitleNote' : undefined}
              />
              {fieldNote?.field === 'title' && <FieldError id="feedbackTitleNote" role="alert">{fieldNote.text}</FieldError>}
            </div>

            {type === 'question' && (
              <SimilarQuestions
                title={title}
                onOpen={(id, number) => {
                  if (!onOpenThread) {
                    setOpenThreadId(id);
                    return;
                  }
                  onOpenChange(false);
                  onOpenThread(id, number);
                }}
                refreshKey={similarRefresh}
              />
            )}

            <div className="space-y-2">
              <label className="text-label font-medium">{t(($) => $.shared.feedback.dialog.category)}</label>
              <Select value={category} onValueChange={(value) => setCategory(value as FeedbackCategory)}>
                <SelectTrigger aria-label={t(($) => $.shared.feedback.dialog.category)}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CATEGORY_OPTIONS[type].map((option) => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-label font-medium">{copy.bodyLabel}</span>
                <Meta>{t(($) => $.shared.feedback.dialog.characterCount, { length: body.length, max: FEEDBACK_BODY_MAX })}</Meta>
              </div>
              <FeedbackLinkContext.Provider value={capabilities.linkPlace ?? APP_FEEDBACK_LINK_PLACE}>
                <PromptField
                  value={body}
                  onChange={(next) => setBody(next.slice(0, FEEDBACK_BODY_MAX))}
                  vocabulary={plainVocab}
                  markdown
                  markdownPreview={FeedbackPreview}
                  ariaLabel={copy.bodyLabel}
                  placeholder={copy.bodyPlaceholder}
                  className="h-[260px]"
                >
                  <FeedbackSuggestPlugin threadTypes={capabilities.threadSearchTypes} />
                </PromptField>
              </FeedbackLinkContext.Provider>
              {fieldNote?.field === 'body' && <FieldError role="alert">{fieldNote.text}</FieldError>}
            </div>

            {/* Bugs only. A suggestion or question is about the game, not about the machine it was written
                on, so there is nothing to disclose because nothing is collected. */}
            {type === 'bug' && <DiagnosticsPanel diagnostics={diagnostics} />}

            {sendError && <FieldError role="alert">{sendError}</FieldError>}

            {!fileTypes.includes('bug') && (
              <Meta as="p">
                <Trans
                  t={t}
                  i18nKey={($) => $.shared.feedback.dialog.bugInApp}
                  components={{ anchor: <a href="/play/" className="underline underline-offset-2 hover:text-foreground" /> }}
                />
              </Meta>
            )}
          </div>
        </ScrollArea>

        {/* Closing keeps the writing, so the footer says "Close" and discarding is its own deliberate
            button — offered only when there is something to lose. */}
        {!openThreadId && (
          <DialogFooter className="sm:justify-between">
            <Button
              variant="ghost"
              className={hasDraftContent({ title, body }) ? 'text-destructive hover:text-destructive' : 'invisible'}
              onClick={discardDraft}
              disabled={isSending || !hasDraftContent({ title, body })}
            >
              {t(($) => $.shared.feedback.dialog.discardDraft)}
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSending}>{t(($) => $.shared.buttons.close)}</Button>
              <Button onClick={submit} disabled={isSending}>{isSending ? t(($) => $.shared.feedback.dialog.sending) : copy.submit}</Button>
            </div>
          </DialogFooter>
        )}

        {/* Keep Draft, Escape and an outside press all leave the draft as it is. */}
        <AlertDialog open={pendingFill !== null} onOpenChange={(next) => { if (!next) setPendingFill(null); }}>
          <AlertDialogContent
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              document.getElementById('feedbackTitle')?.focus();
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>{t(($) => $.shared.feedback.dialog.replaceDraftTitle)}</AlertDialogTitle>
              <AlertDialogDescription>{t(($) => $.shared.feedback.dialog.replaceDraft)}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t(($) => $.shared.feedback.dialog.keepDraft)}</AlertDialogCancel>
              <AlertDialogAction className={buttonVariants({ variant: 'destructive' })} onClick={replaceDraft}>
                {t(($) => $.shared.feedback.dialog.replace)}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
