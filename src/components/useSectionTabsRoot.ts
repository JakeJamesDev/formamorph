import { useIsMobile } from '@/lib/useIsMobile';

/** The `Tabs` root props `SectionTabs` needs: the Sections bar wants a vertical list with manual activation. */
export function useSectionTabsRoot() {
  const isMobile = useIsMobile();
  const orientation: 'vertical' | 'horizontal' = isMobile ? 'vertical' : 'horizontal';
  const activationMode: 'manual' | 'automatic' = isMobile ? 'manual' : 'automatic';
  return {
    isMobile,
    rootProps: { orientation, activationMode } as const,
  };
}
