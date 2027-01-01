import { API_BASE_URL } from '@/lib/apiBase';
import { USAGE_REPORTS_ENABLED } from '@/lib/featureFlags';

/** Whether this build has a community server to report to. A Steam build never reports. */
export const usageServerAvailable = (): boolean => USAGE_REPORTS_ENABLED && API_BASE_URL !== '';

/** Whether this build reports usage. Dev servers and debug builds use the live API, so they never report. */
export const reportsUsage = (): boolean => import.meta.env.PROD && usageServerAvailable();
