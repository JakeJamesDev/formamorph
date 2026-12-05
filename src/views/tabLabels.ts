/** A tab table with the name the player reads in place of its fixed English `label`, which the surface labels keep. */
export function withTabLabels<Tab extends { value: string; label: string }>(
  tabs: readonly Tab[],
  label: (value: Tab['value']) => string,
): (Omit<Tab, 'label'> & { label: string })[] {
  return tabs.map((tab) => ({ ...tab, label: label(tab.value) }));
}
