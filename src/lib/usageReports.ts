import { API_BASE_URL } from '@/lib/apiBase';
import { HOSTED_AI_AVAILABLE } from '@/lib/hostedAi/hostedUrls';

/** Whether this build has a community server to report to: Formamorph AI's test. A Steam build has none. */
export const usageServerAvailable = (): boolean => HOSTED_AI_AVAILABLE && API_BASE_URL !== '';

/** Whether this build reports usage. Dev servers and debug builds use the live API, so they never report. */
export const reportsUsage = (): boolean => import.meta.env.PROD && usageServerAvailable();
