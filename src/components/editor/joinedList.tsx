import { Fragment, type ReactNode } from 'react';
import { formatListParts } from '@/i18n/formatLocale';

/** `A`, `A and B`, `A, B, and C`, in the format locale's words. */
export function joinedList(items: readonly ReactNode[]): ReactNode {
  return formatListParts(items).map((part, i) => <Fragment key={i}>{part}</Fragment>);
}
