import { useEffect, useState } from 'react';
import { Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ContextMenuItem, ContextMenuSeparator } from '@/components/ui/context-menu';
import { currentPick, outlinePick, requestCorrection, type TextPick } from '@/lib/correctionPick/pick';

/** The row that opens the correction dialog for the picked text. */
export function CorrectionMenuRow({ pick }: { pick: TextPick }) {
  const { t } = useTranslation('shared');
  useEffect(() => {
    outlinePick(pick.element);
    return () => outlinePick(null);
  }, [pick]);
  return (
    <ContextMenuItem data-correction-row onSelect={() => requestCorrection(pick.candidates)}>
      <Languages aria-hidden className="h-4 w-4" />
      {t(($) => $.shared.corrections.pick.menuItem)}
    </ContextMenuItem>
  );
}

/**
 * A surface menu's correction section. Place it right above the item's own actions; it draws nothing when
 * the right-clicked text fits no key.
 */
export function CorrectionMenuSection() {
  // The pick is the right-click that opened this menu; it never changes while the menu is open.
  const [pick] = useState(currentPick);
  if (!pick) return null;
  return (
    <>
      <CorrectionMenuRow pick={pick} />
      <ContextMenuSeparator />
    </>
  );
}
