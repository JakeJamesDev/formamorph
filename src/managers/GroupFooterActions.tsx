import { useTranslation } from 'react-i18next';
import { Copy, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DetailFooterLead } from '@/components/ui/detail-footer';

export interface GroupFooterProps {
  /** Deletes the group, lifting what it holds to its parent. */
  onDelete: () => void;
  /** Absent for a kind with no duplicate. */
  onDuplicate?: () => void;
}

/** An organizing group's actions, at the left of its panel's footer. */
const GroupFooterActions = ({ onDelete, onDuplicate }: GroupFooterProps) => {
  const { t } = useTranslation(['editor', 'shared']);
  return (
    <DetailFooterLead>
      <Button variant="destructive" size="sm" className="gap-1.5" onClick={onDelete}>
        <Trash2 className="h-4 w-4" aria-hidden /> {t(($) => $.editor.groupFooterActions.deleteGroup)}
      </Button>
      {onDuplicate && (
        <Button variant="outline" size="sm" className="gap-1.5" onClick={onDuplicate}>
          <Copy className="h-4 w-4" aria-hidden /> {t(($) => $.shared.buttons.duplicate)}
        </Button>
      )}
    </DetailFooterLead>
  );
};

export default GroupFooterActions;
