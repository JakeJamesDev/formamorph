/** One card field an import dropped: its SillyTavern name and its text. */
export interface DroppedField {
  field: string;
  text: string;
}

/** What a SillyTavern import could not keep. Built by the parsers, shown once, never stored. */
export interface ImportReport {
  droppedFields: DroppedField[];
  /** Lorebook setting names, each once. */
  unappliedSettings: string[];
  /** Names of outlet entries, which import turned off. */
  outletEntries: string[];
  /** The name of a card's lorebook on a surface that imports only the entity. */
  skippedLorebook?: string;
}

export const emptyImportReport = (): ImportReport => ({ droppedFields: [], unappliedSettings: [], outletEntries: [] });

export function isEmptyImportReport(report: ImportReport): boolean {
  return !report.droppedFields.length && !report.unappliedSettings.length && !report.outletEntries.length
    && !report.skippedLorebook;
}

/** Both reports in one; a setting named by both appears once. */
export function mergeImportReports(a: ImportReport, b: ImportReport): ImportReport {
  const skippedLorebook = a.skippedLorebook ?? b.skippedLorebook;
  return {
    ...(skippedLorebook ? { skippedLorebook } : {}),
    droppedFields: [...a.droppedFields, ...b.droppedFields],
    unappliedSettings: [...new Set([...a.unappliedSettings, ...b.unappliedSettings])],
    outletEntries: [...a.outletEntries, ...b.outletEntries],
  };
}

/** What a report names in the toast: fields, settings, and outlet entries once. */
export function importReportNames(report: ImportReport): string[] {
  return [
    ...report.droppedFields.map(({ field }) => field),
    ...report.unappliedSettings,
    ...(report.outletEntries.length ? ['outlet entries'] : []),
    ...(report.skippedLorebook ? [`the lorebook “${report.skippedLorebook}”`] : []),
  ];
}

/** The View Details text for one file's report. */
export function importReportDetails(fileName: string, report: ImportReport): string {
  return [
    fileName,
    ...(report.skippedLorebook ? [`Lorebook not imported: ${report.skippedLorebook}`] : []),
    ...(report.unappliedSettings.length ? [`Settings that don't apply: ${report.unappliedSettings.join(', ')}`] : []),
    ...(report.outletEntries.length ? [`Outlet entries, turned off: ${report.outletEntries.join(', ')}`] : []),
    ...report.droppedFields.map(({ field, text }) => `Not imported, ${field}:\n${text}`),
  ].join('\n');
}
