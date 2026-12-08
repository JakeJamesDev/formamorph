import { useEffect, useState } from 'react';

/**
 * Whether a modal has been layered over the element, or the element's own menu is open.
 *
 * A Radix dialog marks everything outside itself `aria-hidden` (older browsers) or `inert`, so an
 * ancestor carrying either means the element is on screen but unreachable. Content portaled to
 * `<body>` — a popover anchored to that element — is not marked, so it goes on floating above the
 * dialog with nothing left to point at. Watching the flag is what lets it stand down instead.
 *
 * A popup trigger reports `aria-haspopup` and `aria-expanded`; its open popup sits where a note beside the
 * trigger would, so the note stands down until it closes. A disclosure such as a collapsible panel has no
 * `aria-haspopup`, so its note stays.
 *
 * Only observes while `watching`, so nothing is listening once whatever needed it is gone.
 */
export function useAnchorCovered(anchor: HTMLElement | null, watching: boolean): boolean {
  const [covered, setCovered] = useState(false);

  useEffect(() => {
    if (!anchor || !watching) { setCovered(false); return; }

    const check = () => setCovered(
      Boolean(anchor.closest('[aria-hidden="true"]')) || Boolean(anchor.closest('[inert]'))
        || (anchor.hasAttribute('aria-haspopup') && anchor.getAttribute('aria-expanded') === 'true'),
    );
    check();

    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      // eslint-disable-next-line i18next/no-literal-string -- attribute names
      attributeFilter: ['aria-hidden', 'inert', 'aria-expanded'],
    });
    return () => observer.disconnect();
  }, [anchor, watching]);

  return covered;
}
