import { i18n } from "@/i18n/instance";
import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useState } from "react";
import { toastError } from "@/lib/linkToast";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Hint, Meta } from "@/components/ui/typography";
import { MarkdownRenderer } from "@/components/game/MarkdownRenderer";
import PolicyService from "@/services/PolicyService";
import { setUploadTermsDeclined } from "@/lib/uploadTermsDeclined";
import type { UploadGateState } from "@/types";

interface TermsTabProps {
  /** Whether the tab is visible; the gate is only fetched while it is. */
  active: boolean;
  /** Called after accepting or declining, so the host can re-check whether the tab still applies. */
  onAnswered?: () => void;
}

/**
 * Profile → Terms. The contributor terms, and the decision on them.
 *
 * Unlike the publish-time popup this interrupts nothing, so it stays available after answering: the
 * reader is bound by what they accepted and has to be able to look it up.
 */
export function TermsTab({ active, onAnswered }: TermsTabProps) {
  const { t } = useTranslation('game');
  const [gate, setGate] = useState<UploadGateState | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  // Set when this session declined here, so the note explains what that cost without a refetch.
  const [justDeclined, setJustDeclined] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const state = await PolicyService.fetchPolicies();
      setGate(state.uploadGate);
    } catch (error) {
      toastError(error, i18n.t(($) => $.game.termsTab.loadFailed));
      setGate(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active) load();
  }, [active, load]);

  const answer = async (accepted: boolean) => {
    setIsSaving(true);
    try {
      if (accepted) {
        await PolicyService.acceptUploadGate();
        setGate((prev) => (prev ? { ...prev, accepted: true } : prev));
        setJustDeclined(false);
      } else {
        await PolicyService.declineUploadGate();
        setJustDeclined(true);
      }

      // The publish flow reads this to decide between the full terms and its short blocked notice. Left
      // stale, accepting here would still be met with "you declined these terms" the next time they
      // tried to publish.
      setUploadTermsDeclined(!accepted);
      onAnswered?.();
    } catch (error) {
      toastError(error, t(($) => $.game.termsTab.answerFailed));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading && !gate) {
    return (
      <div className="space-y-3 py-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!gate) {
    return <Meta as="p" className="py-8 text-center">{t(($) => $.game.termsTab.none)}</Meta>;
  }

  return (
    <div className="py-4 space-y-4 min-w-0">
      <div>
        <h3 className="font-medium">{gate.title}</h3>
        {gate.accepted && <p className="text-meta text-success">{t(($) => $.game.termsTab.accepted)}</p>}
      </div>

      <div className="text-label min-w-0"><MarkdownRenderer text={gate.body} /></div>

      {gate.accepted ? (
        <Meta as="p">
          {t(($) => $.game.termsTab.canPublish)}
        </Meta>
      ) : (
        <div className="space-y-3 rounded-md border p-4">
          {justDeclined ? (
            <Meta as="p">
              {t(($) => $.game.termsTab.declined)}
            </Meta>
          ) : (
            <Hint>
              {t(($) => $.game.termsTab.acceptToPublish)}
            </Hint>
          )}

          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => answer(true)} disabled={isSaving}>
              <Check className="mr-2 h-4 w-4" /> {t(($) => $.game.termsTab.accept)}
            </Button>
            {!justDeclined && (
              <Button size="sm" variant="outline" onClick={() => answer(false)} disabled={isSaving}>
                <X className="mr-2 h-4 w-4" /> {t(($) => $.game.termsTab.decline)}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
