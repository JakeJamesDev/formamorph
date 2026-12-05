import { useState, type ReactElement } from "react";
import { toast } from "react-toastify";
import { Trans, useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { i18n } from "@/i18n/instance";
import { toastError } from "@/lib/linkToast";
import { Flag } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useResetOnOpen } from "@/lib/useResetOnOpen";
import {
  REPORT_CATEGORIES,
  REPORT_CATEGORY_LABELS,
  REPORT_DETAILS_MAX,
  reportDraftError,
  type ReportCategory,
  type ReportTargetKind,
} from "@/lib/contentReports";
import type { CatalogKind } from "@/lib/catalogKinds";
import ReportService, { AlreadyReportedError } from "@/services/ReportService";
import { Hint, Meta } from "@/components/ui/typography";

/**
 * What a report is aimed at.
 *
 * `listingKind` names a listing by its kind, as the button that opened this did, so the dialog never
 * says "listing" over a button that said "World". Omit it for the generic word.
 *
 * For comments, `name` is the listing the comment sits on and `author` is who wrote the comment —
 * comments have no name of their own, so the line names both instead.
 */
export interface ReportTarget {
  kind: ReportTargetKind;
  id: string;
  name?: string | null;
  listingKind?: CatalogKind;
  author?: string | null;
}

interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What is being reported. Null closes the dialog without a target to send. */
  target: ReportTarget | null;
}

/** The dialog's title: the listing's kind when the caller named it, else the target's own word. */
function reportTitle(t: TFunction<'shared'>, target: ReportTarget | null): string {
  if (!target) return t(($) => $.shared.community.report.titleContent);
  if (target.kind === 'listing' && target.listingKind) {
    switch (target.listingKind) {
      case 'world': return t(($) => $.shared.community.report.listingKinds.world.title);
      case 'entity': return t(($) => $.shared.community.report.listingKinds.entity.title);
      case 'dictionary': return t(($) => $.shared.community.report.listingKinds.dictionary.title);
      case 'model': return t(($) => $.shared.community.report.listingKinds.model.title);
      case 'mascot': return t(($) => $.shared.community.report.listingKinds.mascot.title);
      case 'prompt': return t(($) => $.shared.community.report.listingKinds.prompt.title);
    }
  }
  switch (target.kind) {
    case 'listing': return t(($) => $.shared.community.report.titleListing);
    case 'comment': return t(($) => $.shared.community.report.titleComment);
    case 'profile': return t(($) => $.shared.community.report.titleProfile);
  }
}

/** The line that names a listing by its kind. */
function listingKindLine(t: TFunction<'shared'>, kind: CatalogKind, name: ReactElement) {
  switch (kind) {
    case 'world': return <Trans t={t} i18nKey={($) => $.shared.community.report.listingKinds.world.reporting} components={{ name }} />;
    case 'entity': return <Trans t={t} i18nKey={($) => $.shared.community.report.listingKinds.entity.reporting} components={{ name }} />;
    case 'dictionary': return <Trans t={t} i18nKey={($) => $.shared.community.report.listingKinds.dictionary.reporting} components={{ name }} />;
    case 'model': return <Trans t={t} i18nKey={($) => $.shared.community.report.listingKinds.model.reporting} components={{ name }} />;
    case 'mascot': return <Trans t={t} i18nKey={($) => $.shared.community.report.listingKinds.mascot.reporting} components={{ name }} />;
    case 'prompt': return <Trans t={t} i18nKey={($) => $.shared.community.report.listingKinds.prompt.reporting} components={{ name }} />;
  }
}

/** The line that names what is reported. */
function ReportingLine({ target, name }: { target: ReportTarget; name: string }) {
  const { t } = useTranslation('shared');
  const strong = (text: string) => <span className="font-medium text-foreground">{text}</span>;

  if (target.kind === 'comment') {
    return target.author
      ? <Trans t={t} i18nKey={($) => $.shared.community.report.reportingComment} components={{ author: strong(target.author), name: strong(name) }} />
      : <Trans t={t} i18nKey={($) => $.shared.community.report.reportingCommentAnonymous} components={{ name: strong(name) }} />;
  }
  if (target.kind === 'listing' && target.listingKind) return listingKindLine(t, target.listingKind, strong(name));
  return target.kind === 'profile'
    ? <Trans t={t} i18nKey={($) => $.shared.community.report.reportingProfile} components={{ name: strong(name) }} />
    : <Trans t={t} i18nKey={($) => $.shared.community.report.reportingListing} components={{ name: strong(name) }} />;
}

/**
 * Report something to staff.
 *
 * One-shot by design: a category, optionally a line about why, and then it is with staff. There is no
 * thread and no status page — the answer arrives once as a message in the reader's inbox, which is why
 * the confirmation here says where to expect it.
 */
export function ReportDialog({ open, onOpenChange, target }: ReportDialogProps) {
  const { t } = useTranslation('shared');
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [details, setDetails] = useState('');
  const [isSending, setIsSending] = useState(false);
  // Set when this reporter's earlier report on the same target is still open. A state rather than a
  // failure, so it is said in the dialog instead of thrown at a toast.
  const [pending, setPending] = useState<string | null>(null);

  useResetOnOpen(open, () => {
    setCategory(null);
    setDetails('');
    setPending(null);
  });

  const submit = async () => {
    if (!target) return;

    const error = reportDraftError({ category, details });
    if (error) {
      toast.error(error);
      return;
    }

    setIsSending(true);
    try {
      await ReportService.file({
        targetKind: target.kind,
        targetId: target.id,
        category: category as ReportCategory,
        details: details.trim() || undefined,
      });

      toast.success(i18n.t(($) => $.shared.community.report.sent));
      onOpenChange(false);
    } catch (e) {
      if (e instanceof AlreadyReportedError) {
        setPending(e.message);
        return;
      }

      toastError(e, i18n.t(($) => $.shared.community.report.sendFailed));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Flag className="h-4 w-4" /> {reportTitle(t, target)}
          </DialogTitle>
          <DialogDescription>
            {/* Said up front, because it is the question that decides whether somebody reports at all. */}
            {t(($) => $.shared.community.report.privacy)}
          </DialogDescription>
        </DialogHeader>

        {pending ? (
          <p className="text-label text-muted-foreground py-2">{pending}</p>
        ) : (
          <div className="space-y-4 py-2">
            {target?.name && (
              <Hint className="truncate">
                <ReportingLine target={target} name={target.name} />
              </Hint>
            )}

            {/* All six at once rather than behind a dropdown: picking the right one *is* the triage
                signal, and the reasons only separate when they can be read against each other. */}
            <fieldset className="space-y-2">
              <legend className="text-label font-medium mb-2">{t(($) => $.shared.community.report.whatIsWrong)}</legend>
              <RadioGroup
                value={category ?? ''}
                onValueChange={(value) => setCategory(value as ReportCategory)}
              >
                {REPORT_CATEGORIES.map((value) => (
                  <div key={value} className="flex items-center gap-2">
                    <RadioGroupItem value={value} id={`report-${value}`} />
                    <label htmlFor={`report-${value}`} className="text-label cursor-pointer">
                      {REPORT_CATEGORY_LABELS[value]}
                    </label>
                  </div>
                ))}
              </RadioGroup>
            </fieldset>

            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <label htmlFor="reportDetails" className="text-label font-medium">
                  {t(($) => $.shared.community.report.anythingElse)}
                </label>
                <Meta>
                  {t(($) => $.shared.community.report.detailsLength, { length: details.length, max: REPORT_DETAILS_MAX })}
                </Meta>
              </div>
              <Hint>{t(($) => $.shared.community.report.optional)}</Hint>
              <Textarea
                id="reportDetails"
                value={details}
                onChange={(e) => setDetails(e.target.value.slice(0, REPORT_DETAILS_MAX))}
                placeholder={t(($) => $.shared.community.report.detailsPlaceholder)}
                className="h-28"
              />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSending}>
            {pending ? t(($) => $.shared.buttons.close) : t(($) => $.shared.buttons.cancel)}
          </Button>
          {!pending && (
            <Button onClick={submit} disabled={isSending || !category}>
              {isSending ? t(($) => $.shared.community.report.sending) : t(($) => $.shared.community.report.send)}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
