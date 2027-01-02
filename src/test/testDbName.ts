import type { DatabaseName } from '@/lib/databaseNames';

/** A throwaway database name, which is on neither list, for a test of the database helpers. */
export const testDbName = (name: string) => name as DatabaseName;
