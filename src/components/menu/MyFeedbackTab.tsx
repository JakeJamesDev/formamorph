import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { FeedbackList } from "@/components/menu/FeedbackList";
import { FeedbackThreadView } from "@/components/menu/FeedbackThreadView";
import { FeedbackDialog } from "@/components/menu/FeedbackDialog";
import { useFeedbackListPlace } from "@/components/menu/useFeedbackListPlace";
import { useFeedbackFilters } from "@/components/menu/useFeedbackFilters";
import { UserFilterRow } from "@/components/menu/FeedbackFilterRow";
import {
  ANY_STATUS, FILTERED_EMPTY_LABELS, USER_HIDDEN_FILTERS,
  categoryFilterValue, scopeFilterValue, statusFilterValue, userFilterDefaults,
} from "@/lib/feedbackPresentation";
import AuthService from "@/services/AuthService";
import { isStaff } from "@/lib/roles";
import { APP_FEEDBACK_CAPABILITIES, type FeedbackCapabilities, type FeedbackNotify } from "@/lib/feedbackCapabilities";
import type { FeedbackType } from "@/types";

interface MyFeedbackTabProps {
  /** Whether the tab is visible; the list only fetches while it is. */
  active: boolean;
  /** Which branch this tab is for. */
  type: FeedbackType;
  /** Called after anything that changes the unread count, so the Feedback button's badge can be re-read. */
  onChanged?: () => void;
  /** Reports each result to the reader. */
  notify: FeedbackNotify;
  /** What this surface may show and do; the app's full set when omitted. */
  capabilities?: FeedbackCapabilities;
  /** Set for a guest: Vote, Reply and New call it instead of the service. */
  onGuestWrite?: () => void;
  /** Opens a thread somewhere else; the tab then never shows one itself. */
  onOpenThread?: (id: string, number: number) => void;
}

/** What each tab's file button offers, and what it says when nothing matches. */
function tabCopy(t: TFunction<'shared'>, type: FeedbackType): { emptyMine: string; emptyAll: string; emptySearch: string; button: string } {
  switch (type) {
    case 'bug': return {
      emptyMine: t(($) => $.shared.myFeedback.bug.emptyMine),
      emptyAll: t(($) => $.shared.myFeedback.bug.emptyAll),
      emptySearch: t(($) => $.shared.myFeedback.bug.emptySearch),
      button: t(($) => $.shared.myFeedback.bug.button),
    };
    case 'suggestion': return {
      emptyMine: t(($) => $.shared.myFeedback.suggestion.emptyMine),
      emptyAll: t(($) => $.shared.myFeedback.suggestion.emptyAll),
      emptySearch: t(($) => $.shared.myFeedback.suggestion.emptySearch),
      button: t(($) => $.shared.myFeedback.suggestion.button),
    };
    case 'question': return {
      emptyMine: t(($) => $.shared.myFeedback.question.emptyMine),
      emptyAll: t(($) => $.shared.myFeedback.question.emptyAll),
      emptySearch: t(($) => $.shared.myFeedback.question.emptySearch),
      button: t(($) => $.shared.myFeedback.question.button),
    };
  }
}

/**
 * Feedback → Bugs / Suggestions / Questions. One branch of the tree from the reader's side: their own threads, or
 * everyone's. No triage controls either way — moving something through triage is the team's call, even
 * when the reader happens to be on the team.
 */
export function MyFeedbackTab({
  active, type, onChanged, notify, capabilities = APP_FEEDBACK_CAPABILITIES, onGuestWrite, onOpenThread,
}: MyFeedbackTabProps) {
  const { t } = useTranslation('shared');
  const { page, setPage, openId, open, back, nonce, refresh, listRef } = useFeedbackListPlace();
  const filters = useFeedbackFilters(userFilterDefaults(type), USER_HIDDEN_FILTERS, () => setPage(1));
  const { search } = filters;
  const { status, category, sort, scope } = filters.values;
  const [filing, setFiling] = useState(false);

  // Staff who find a thread here are still the team, so they answer from here rather than being told
  // replies are somebody else's business. Triage stays in the Admin Panel.
  const viewerIsStaff = capabilities.staffControls && isStaff(AuthService.getCurrentUser());

  const changed = () => {
    refresh();
    onChanged?.();
  };

  const copy = tabCopy(t, type);
  // A search names itself, a narrowed status says the filter hid the threads, and only the widest view can say none exist.
  const emptyLabel = search
    ? copy.emptySearch
    : status !== ANY_STATUS
      ? FILTERED_EMPTY_LABELS[type]
      : scope === 'mine' ? copy.emptyMine : copy.emptyAll;

  return (
    <>
      {openId && (
        <FeedbackThreadView
          threadId={openId}
          isAdmin={viewerIsStaff}
          onBack={back}
          onChanged={changed}
          notify={notify}
          capabilities={capabilities}
          onGuestWrite={onGuestWrite}
        />
      )}

      {/* Hidden, not unmounted, under an open thread: Back returns to the same rows. */}
      <div ref={listRef} hidden={openId !== null} className="py-4 min-w-0">
        <UserFilterRow
          type={type}
          filters={filters}
          fileLabel={copy.button}
          onFile={onGuestWrite ?? (() => setFiling(true))}
          showScope={!onGuestWrite}
        />

        <FeedbackList
          active={active}
          type={type}
          scope={scopeFilterValue(scope)}
          status={statusFilterValue(status, type)}
          category={categoryFilterValue(category)}
          sort={sort}
          search={search}
          page={page}
          onPageChange={setPage}
          refreshNonce={nonce}
          onOpen={onOpenThread ?? open}
          emptyLabel={emptyLabel}
          notify={notify}
          capabilities={capabilities}
          onGuestWrite={onGuestWrite}
        />

        <FeedbackDialog
          open={filing}
          onOpenChange={setFiling}
          initialType={type}
          onFiled={(thread) => {
            changed();
            onOpenThread?.(thread.id, thread.number);
          }}
          onOpenThread={onOpenThread}
          notify={notify}
          capabilities={capabilities}
        />
      </div>
    </>
  );
}
