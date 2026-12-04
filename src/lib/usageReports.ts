/** Whether this build reports to the public usage totals. Dev servers and debug builds use the live API, so they never report. */
export const reportsUsage = (): boolean => import.meta.env.PROD;
