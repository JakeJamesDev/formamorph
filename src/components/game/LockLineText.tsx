import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';
import { lockLinePlain, type LockLine } from '@/lib/inPlayWorld';

/** A locked location's line as the player reads it: the author's Locked text resolved, or the lock line. */
export function LockLineText({ line, resolveText }: { line: LockLine; resolveText: (text: string) => string }) {
  return <>{lockLinePlain(line, resolveText)}</>;
}

/** The lock beside a locked location's name. */
export function LockMark() {
  const { t } = useTranslation('play');
  return <Lock role="img" aria-label={t(($) => $.play.lockMark)} className="h-3.5 w-3.5 shrink-0" />;
}
