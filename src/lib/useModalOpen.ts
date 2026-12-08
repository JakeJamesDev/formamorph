import { useEffect, useState } from 'react';
import { openModals } from '@/components/ui/dialog-focus';

/** True while any modal dialog is open anywhere in the document, wherever its state lives. */
export function useModalOpen(): boolean {
  const [open, setOpen] = useState(() => openModals().length > 0);
  useEffect(() => {
    const check = () => setOpen(openModals().length > 0);
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state', 'aria-modal', 'role'] });
    return () => observer.disconnect();
  }, []);
  return open;
}
