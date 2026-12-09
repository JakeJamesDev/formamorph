import { pageLanguageReady } from '@/i18n/siteHeader';
import { createRoot } from 'react-dom/client';
import { clearDeletionCancellation, hasDeletionCancellation } from '@/lib/deletionCancellation';
import { SiteHeader } from './components/SiteHeader';

// The static fallback header stays until the page's language is ready; a failed catalog load renders in English.
const header = document.querySelector('[data-site-header]');
const renderHeader = () => { if (header) createRoot(header).render(<SiteHeader staticPage />); };
void pageLanguageReady.then(renderHeader, renderHeader);

const notice = document.querySelector<HTMLElement>('[data-deletion-notice]');
if (notice && hasDeletionCancellation()) {
  notice.hidden = false;
  clearDeletionCancellation();
}
