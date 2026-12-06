import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { collectDiagnostics, formatDiagnostics } from './bugDiagnostics';
import { describeError } from './errorDetails';

/** The error and component stack as text a user can paste into a report. */
export function crashReportText(error: unknown, componentStack: string): string {
  const { message, details } = describeError(error, i18n.t(($) => $.game.crashReport.stoppedWorking));
  const stack = componentStack.trim();
  return [message, details, stack && fixedEnglish(`Component stack:\n${stack}`), formatDiagnostics(collectDiagnostics())]
    .filter(Boolean)
    .join('\n\n');
}
