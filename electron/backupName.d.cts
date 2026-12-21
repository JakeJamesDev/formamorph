export const TEMP_SUFFIX: string;
export function backupName(installId: string, time: number): string;
export function parseBackupName(name: unknown): { installId: string; time: number } | null;
