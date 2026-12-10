/**
 * Copy Details of a World Doctor rule that threw or was stopped. Built where the rule ran, so it holds
 * frames from that thread, and never the error's message: a V8 message quotes the input it choked on.
 */
import { APP_VERSION } from '@/lib/appVersion';
import { stackFrames } from '@/lib/errorDetails';
import { fixedEnglish } from '@/lib/fixedEnglish';

/** Why a rule gave no findings: it threw, or it ran past the deadline and was skipped. */
export type CheckFailureKind = 'failed' | 'timed-out';

/** The report a failure finding copies: rule id, error name or "timed out", stack frames, app version. */
export function checkFailureDetails(ruleId: string, kind: CheckFailureKind, error?: unknown): string {
  const lines: string[] = [fixedEnglish('Test Bench check failed'), fixedEnglish(`Check: ${ruleId}`)];
  if (kind === 'timed-out') {
    lines.push(fixedEnglish('Error: timed out'));
  } else {
    lines.push(fixedEnglish(`Error: ${error instanceof Error ? error.name : typeof error}`));
    const frames = error instanceof Error ? stackFrames(error) : [];
    if (frames.length) lines.push(fixedEnglish('Stack:'), ...frames);
  }
  lines.push(fixedEnglish(`Version: ${APP_VERSION}`));
  return lines.join('\n');
}
