// First import: it must evaluate before any dependency that iterates a ReadableStream at module load.
import './lib/polyfills/readableStreamAsyncIterator'
// Starts the catalog before any app module evaluates.
import './i18n/app'
import { createRoot } from 'react-dom/client'
import App from './App'
import './fonts'
import './index.css'
import './lib/buildInfo'
import { trackDevicePixelRatio } from './lib/devicePixelGrid'
import { installWindowChrome } from './lib/windowChrome'
import { installGlobalErrorHandlers } from './lib/globalErrorHandlers'
import { installDevFeedbackStub } from './lib/dev/devFeedbackStub'
import { installDevCorrectionsStub } from './lib/dev/devCorrectionsStub'
import { installDevReviewStub } from './lib/dev/devReviewStub'
import { installDevLikesStub } from './lib/dev/devLikesStub'
import { installDevHiddenGemsStub } from './lib/dev/devHiddenGemsStub'
import { installDevNewerFormatStub } from './lib/dev/devNewerFormatStub'
import { installDevServerSettingsStub } from './lib/dev/devServerSettingsStub'
import { installDevEmailMarkerStub } from './lib/dev/devEmailMarkerRoute'

installWindowChrome()
trackDevicePixelRatio()
installGlobalErrorHandlers()
// Static, so the stub is in place before the first list fetches.
if (import.meta.env.DEV) installDevFeedbackStub()
if (import.meta.env.DEV) installDevCorrectionsStub()
if (import.meta.env.DEV) installDevReviewStub()
if (import.meta.env.DEV) installDevLikesStub()
if (import.meta.env.DEV) installDevHiddenGemsStub()
if (import.meta.env.DEV) installDevNewerFormatStub()
if (import.meta.env.DEV) installDevServerSettingsStub()
if (import.meta.env.DEV) installDevEmailMarkerStub()
if (import.meta.env.DEV && import.meta.env.VITE_FM_HOLD_UPDATES) void import('./lib/dev/heldUpdatesBanner')

const mount = () => createRoot(document.getElementById('root')!).render(

    <App />
)

// The avatars and locked-world routes rewrite the libraries before anything lists them.
if (import.meta.env.DEV) {
  void Promise.all([
    import('./lib/dev/devAvatars').then(({ installDevAvatars }) => installDevAvatars()),
    import('./lib/dev/devLockedWorld').then(({ installDevLockedWorld }) => installDevLockedWorld()),
    import('./lib/dev/devLockedSave').then(({ installDevLockedSave }) => installDevLockedSave()),
  ]).catch(console.error).then(mount)
} else mount()
