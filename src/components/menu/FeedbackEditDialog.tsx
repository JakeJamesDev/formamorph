import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "@/i18n/instance";
import { useMountedRef } from "@/lib/useMountedRef";
import { Pencil } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FieldError, Meta } from "@/components/ui/typography";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PromptField from "@/components/prompt/PromptField";
import { FeedbackPreview } from "@/components/menu/FeedbackPreview";
import { FeedbackSuggestPlugin } from "@/components/menu/FeedbackSuggestPlugin";
import { plainVocabulary } from "@/lib/chipVocabulary";
import { CATEGORY_OPTIONS, FEEDBACK_TYPE_LABELS } from "@/lib/feedbackPresentation";
import { categoryForType, changedFields, type EditDraft } from "@/lib/feedbackEditing";
import FeedbackService from "@/services/FeedbackService";
import { DetailedError } from "@/lib/errorDetails";
import type { FeedbackNotify } from "@/lib/feedbackCapabilities";
import type { FeedbackCategory, FeedbackThread, FeedbackType } from "@/types";
import { FEEDBACK_TYPES } from "@/lib/feedbackLists";

/** Mirrors the server's caps so the fields agree with what it will accept. */
const TITLE_MAX = 120;
const BODY_MAX = 4000;

/** Each type with its article, in the staff-only move warning (Q9). */
// eslint-disable-next-line no-restricted-syntax -- staff-only text (Q9): the move warning's nouns
const MOVE_TO: Record<FeedbackType, string> = { bug: 'a bug report', suggestion: 'a suggestion', question: 'a question' };

interface FeedbackEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  thread: FeedbackThread;
  /** Whether to offer the title and description. */
  mayEditProse: boolean;
  /** Whether to offer the category and the branch it sits on. */
  mayRefile: boolean;
  /** Handed the thread as it now reads. */
  onSaved: (thread: FeedbackThread) => void;
  /** Reports each result to the reader. */
  notify: FeedbackNotify;
  /** Says a failed save inside the dialog, where the reader is looking; a 401 still goes to `notify`. */
  inlineNote?: boolean;
  /** The boards `#` suggestions search, or null for every board the reader may read. */
  threadSearchTypes: readonly FeedbackType[] | null;
}

/**
 * Rewriting a report.
 *
 * The dialog only ever shows what this reader may change, so there is nothing to press that would be
 * refused: a reporter sees their own words, the team sees the filing, and on a bug they see both.
 */
export function FeedbackEditDialog({
  open, onOpenChange, thread, mayEditProse, mayRefile, onSaved, notify, inlineNote = false, threadSearchTypes,
}: FeedbackEditDialogProps) {
  const { t } = useTranslation('shared');
  const [failure, setFailure] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditDraft>({
    title: thread.title, body: thread.body, category: thread.category, type: thread.type,
  });
  const [saving, setSaving] = useState(false);
  const mounted = useMountedRef();
  // No chip family: a report is prose, and an authored world's placeholders mean nothing in one.
  const [plainVocab] = useState(() => plainVocabulary());

  // Reset on every open, and whenever the thread underneath changes — a stale draft would quietly
  // overwrite somebody else's edit with what was on screen before it.
  useEffect(() => {
    if (open) {
      setFailure(null);
      setDraft({ title: thread.title, body: thread.body, category: thread.category, type: thread.type });
    }
  }, [open, thread]);

  const categories = CATEGORY_OPTIONS[draft.type as FeedbackType];
  // A type move takes the category with it: the two lists share only three values, so whatever was
  // selected is usually not one the new branch has.
  const pickType = (type: string) => {
    setDraft((prev) => ({ ...prev, type, category: categoryForType(type, prev.category) }));
  };

  const changes = changedFields(draft, thread, { prose: mayEditProse, refile: mayRefile });
  const nothingToSave = Object.keys(changes).length === 0;
  const incomplete = mayEditProse && (!draft.title.trim() || !draft.body.trim());

  const save = async () => {
    setFailure(null);
    setSaving(true);
    try {
      onSaved(await FeedbackService.update(thread.id, changes as {
        title?: string; body?: string; category?: FeedbackCategory; type?: FeedbackType;
      }));
      onOpenChange(false);
      notify(i18n.t(($) => $.shared.feedback.edit.saved), 'success');
    } catch (error) {
      if (inlineNote && !(error instanceof DetailedError && error.status === 401)) {
        if (mounted.current) setFailure(i18n.t(($) => $.shared.feedback.edit.saveFailed));
      } else notify(i18n.t(($) => $.shared.feedback.edit.saveFailed), 'error', error);
    } finally {
      if (mounted.current) setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[640px] max-h-[90dvh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Pencil className="h-4 w-4" /> {t(($) => $.shared.feedback.edit.title)}</DialogTitle>
          <DialogDescription>
            {/* eslint-disable i18next/no-literal-string -- staff-only text (Q9): refiling is staff's */}
            {mayEditProse && mayRefile
              ? 'Edit the text, or change its “Kind” or “Category”.'
              : mayEditProse
                ? t(($) => $.shared.feedback.edit.ownTextDescription)
                : 'Change its “Kind” or “Category”. Its text stays as its author wrote it.'}
            {/* eslint-enable i18next/no-literal-string */}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 min-h-0">
          <div className="space-y-4">
            {mayEditProse && (
              <>
                <div className="space-y-2">
                  <label htmlFor="feedback-edit-title" className="text-label font-medium">{t(($) => $.shared.feedback.edit.titleLabel)}</label>
                  <Input
                    id="feedback-edit-title"
                    value={draft.title}
                    maxLength={TITLE_MAX}
                    onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-label font-medium">{t(($) => $.shared.feedback.edit.description)}</span>
                    <Meta>{t(($) => $.shared.feedback.edit.characterCount, { length: draft.body.length, max: BODY_MAX })}</Meta>
                  </div>
                  <PromptField
                    value={draft.body}
                    onChange={(body) => setDraft((prev) => ({ ...prev, body: body.slice(0, BODY_MAX) }))}
                    vocabulary={plainVocab}
                    markdown
                    markdownPreview={FeedbackPreview}
                    ariaLabel={t(($) => $.shared.feedback.edit.description)}
                    className="h-[240px]"
                  >
                    <FeedbackSuggestPlugin thread={thread.id} threadTypes={threadSearchTypes} />
                  </PromptField>
                </div>
              </>
            )}

            {/* eslint-disable i18next/no-literal-string -- staff-only text (Q9): refiling is staff's */}
            {mayRefile && (
              <div className="flex flex-wrap gap-4">
                <div className="space-y-2 min-w-[160px] flex-1">
                  <span className="text-label font-medium">Kind</span>
                  <Select value={draft.type} onValueChange={pickType}>
                    <SelectTrigger aria-label="Kind"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {FEEDBACK_TYPES.map((value) => (
                        <SelectItem key={value} value={value}>{FEEDBACK_TYPE_LABELS[value].one}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2 min-w-[160px] flex-1">
                  <span className="text-label font-medium">Category</span>
                  <Select
                    value={draft.category}
                    onValueChange={(category) => setDraft((prev) => ({ ...prev, category }))}
                  >
                    <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {categories.map((option) => (
                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {/* Said before it happens, not discovered after: a move costs the reporter's machine details
                and puts the thread back at the start of triage. */}
            {draft.type !== thread.type && (
              <Meta as="p" className="rounded-md border border-warning/40 bg-warning/5 p-3">
                Moving this to {MOVE_TO[draft.type as FeedbackType]} sets its status
                back to Open{thread.acceptedAnswer ? ' and clears the accepted answer' : ''}{thread.type === 'bug' ? ', and deletes the Version, Platform and System it was filed with' : ''}.
                Its replies and votes stay.{draft.type === 'bug' && ' Only the reporter and staff can reply to a bug.'}
              </Meta>
            )}
            {/* eslint-enable i18next/no-literal-string */}
          </div>
        </ScrollArea>

        {failure && <FieldError role="alert">{failure}</FieldError>}

        <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>{t(($) => $.shared.buttons.cancel)}</Button>
          <Button onClick={save} disabled={saving || nothingToSave || incomplete}>
            {saving ? t(($) => $.shared.feedback.edit.saving) : t(($) => $.shared.feedback.edit.save)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
