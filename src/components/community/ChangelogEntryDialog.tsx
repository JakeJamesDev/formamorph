import { useState } from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "@/i18n/instance";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FieldError, Hint, Meta } from "@/components/ui/typography";
import { DateTimeField } from "@/components/ui/date-time-field";
import PromptField from "@/components/prompt/PromptField";
import { plainVocabulary } from "@/lib/chipVocabulary";
import { useResetOnOpen } from "@/lib/useResetOnOpen";
import {
  CHANGELOG_BODY_MAX,
  CHANGELOG_TITLE_MAX,
  changelogDraftError,
  todayForDateInput,
  type ChangelogDraft,
} from "@/lib/listingChangelog";

interface ChangelogEntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The entry being rewritten. Absent writes a new one, dated today. */
  entry?: ChangelogDraft | null;
  /** Hands back the finished draft. Throwing leaves the popup open with the message. */
  onSubmit: (draft: ChangelogDraft) => void | Promise<void>;
  /** The button's word, so the publish flow can say what it is really doing ("Attach"). */
  submitLabel?: string;
  /** Replaces the default line under the title, for a surface where the entry is not sent immediately. */
  description?: string;
}

/**
 * The one popup that writes a Changelog Entry.
 *
 * Every surface uses this one — adding, backfilling, rewriting, and the optional note attached to a
 * publish — so writing an entry is the same act wherever it starts. It edits exactly one entry and knows
 * nothing about where the entry goes; the caller decides whether "submit" means a request now or a draft
 * held until a publish succeeds.
 */
export function ChangelogEntryDialog({
  open, onOpenChange, entry = null, onSubmit, submitLabel, description,
}: ChangelogEntryDialogProps) {
  const { t } = useTranslation('shared');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [date, setDate] = useState(todayForDateInput());
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const editing = Boolean(entry);

  // On open rather than on close: clearing in the close handler would revert the still-visible fields
  // for the frames the exit animation keeps them mounted.
  useResetOnOpen(open, () => {
    setTitle(entry?.title ?? '');
    setBody(entry?.body ?? '');
    setDate(entry?.date ?? todayForDateInput());
    setError('');
    setSaving(false);
  });

  const handleSubmit = async () => {
    const draft: ChangelogDraft = { title: title.trim(), body: body.trim(), date };
    const invalid = changelogDraftError(draft);
    if (invalid) {
      setError(invalid);
      return;
    }

    setSaving(true);
    try {
      await onSubmit(draft);
      onOpenChange(false);
    } catch (failure) {
      // Kept in the popup rather than thrown at a toast: what the author wrote is still on screen, and a
      // refusal they can act on belongs beside the field it is about.
      setError((failure as Error).message || i18n.t(($) => $.shared.community.changelog.saveFailed));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[85dvh] flex flex-col">
        <DialogHeader>
          <DialogTitle>{editing ? t(($) => $.shared.community.changelog.editTitle) : t(($) => $.shared.community.changelog.addTitle)}</DialogTitle>
          <DialogDescription>
            {description ?? t(($) => $.shared.community.changelog.dialogDescription)}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 min-h-0">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="changelogTitle">{t(($) => $.shared.community.changelog.titleLabel)}</Label>
              <Input
                id="changelogTitle"
                value={title}
                maxLength={CHANGELOG_TITLE_MAX}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={t(($) => $.shared.community.changelog.titlePlaceholder)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="changelogDate">{t(($) => $.shared.community.changelog.dateLabel)}</Label>
              {/* The reason the field is here at all: a history written after the fact should carry the days
                  it happened on, not the day it was typed up. */}
              <Hint>{t(($) => $.shared.community.changelog.dateHint)}</Hint>
              {/* The app's own calendar, not the browser's — which follows the operating system's theme and
                  cannot be styled. Day-only: an entry is dated to the day, and an hour on it would be a
                  control that changes nothing. */}
              <DateTimeField id="changelogDate" label={t(($) => $.shared.community.changelog.dateLabel)} value={date} onChange={setDate} dateOnly />
            </div>

            {/* Lexical renders a div, so the caption names the field through `ariaLabel` rather than `htmlFor`. */}
            <div className="space-y-2 min-w-0">
              <Label>{t(($) => $.shared.community.changelog.whatChanged)}</Label>
              <PromptField
                value={body}
                onChange={(next) => setBody(next.slice(0, CHANGELOG_BODY_MAX))}
                vocabulary={plainVocabulary()}
                markdown
                ariaLabel={t(($) => $.shared.community.changelog.whatChanged)}
                placeholder={t(($) => $.shared.community.changelog.bodyPlaceholder)}
              />
              <Meta as="p" className="text-right">
                {body.length} / {CHANGELOG_BODY_MAX}
              </Meta>
            </div>

            {error && (
              <FieldError role="alert">{error}</FieldError>
            )}
          </div>
        </ScrollArea>

        <DialogFooter className="flex flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            {t(($) => $.shared.buttons.cancel)}
          </Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? t(($) => $.shared.community.changelog.saving) : submitLabel ?? (editing ? t(($) => $.shared.community.changelog.saveEntry) : t(($) => $.shared.community.changelog.addEntry))}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
