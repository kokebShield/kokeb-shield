// OWNER: Jemmy | TASK: A10 | STATUS: implemented
import { runGoldenPathCli } from '../backend/src/test/runGoldenPath.js';

runGoldenPathCli().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : 'Golden-path API test failed');
  process.exit(1);
});
