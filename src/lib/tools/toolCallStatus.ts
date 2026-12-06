import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';

/** The status line while requests wait on Tool calls: each Tool named once, in call order. Null with none. */
export function toolCallStatus(rounds: readonly (readonly string[])[]): string | null {
  const names = [...new Set(rounds.flat())];
  return names.length ? i18n.t(($) => $.game.toolCallStatus, { names: formatList(names, 'unit') }) : null;
}
