// eslint-disable-next-line i18next/no-literal-string -- a JavaScript directive
'use strict';

// Pure on purpose: the renderer imports this file too, so it uses no Node API and no require.

/** Marks a backup that is still being written. */
const TEMP_SUFFIX = '.tmp';

const NAME = /^formamorph-auto-([0-9a-f]{12})-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})Z\.json\.gz$/;

/** The file name of an auto backup. The time is UTC, with no colons, which Windows refuses in a name. */
function backupName(installId, time) {
  const stamp = new Date(time).toISOString().slice(0, 19).replaceAll(':', '-');
  // eslint-disable-next-line i18next/no-literal-string -- a file name
  return `formamorph-auto-${installId}-${stamp}Z.json.gz`;
}

/** The install and time a backup's name carries, or null for any other file. A temp name is not a backup. */
function parseBackupName(name) {
  const match = typeof name === 'string' ? NAME.exec(name) : null;
  if (!match) return null;
  const [, installId, day, hours, minutes, seconds] = match;
  // eslint-disable-next-line i18next/no-literal-string -- an ISO time
  const time = Date.parse(`${day}T${hours}:${minutes}:${seconds}Z`);
  return Number.isNaN(time) ? null : { installId, time };
}

const nameOrNull = (value) => (parseBackupName(value) ? value : null);

/** Marks with only backup names in them, whatever `value` holds. */
function cleanMarks(value) {
  // A file from before the list names one partial backup.
  const partials = Array.isArray(value?.partials) ? value.partials : [value?.partial];
  return { held: nameOrNull(value?.held), partials: partials.filter(parseBackupName), releaseDue: value?.releaseDue === true };
}

/** The marks a marks file holds. A missing or damaged file is no marks. */
function parseMarks(text) {
  try {
    return cleanMarks(JSON.parse(text));
  } catch {
    return cleanMarks(null);
  }
}

module.exports = { TEMP_SUFFIX, backupName, parseBackupName, cleanMarks, parseMarks };
