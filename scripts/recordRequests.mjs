// Records the app's requests again, and prints which cases changed. See src/test/requestRecording.
import { spawnSync } from 'node:child_process';

const run = spawnSync(process.execPath, ['scripts/runTests.mjs', 'run', 'src/test/requestRecording', '--disableConsoleIntercept'], {
  stdio: 'inherit',
  env: { ...process.env, RECORD_REQUESTS: '1' },
});
process.exit(run.status ?? 1);
