import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const app = 'd:/source_code/plushify/app';
const scratch = 'd:/source_code/plushify/_scratch/';

const tsc = spawnSync('npx', ['tsc', '-b'], { cwd: app, shell: true, encoding: 'utf8' });
writeFileSync(scratch + 'tsc.log', `${tsc.stdout || ''}${tsc.stderr || ''}\nTSC_EXIT=${tsc.status}\n`);

const vitest = spawnSync('npx', ['vitest', 'run', '--reporter=dot'], { cwd: app, shell: true, encoding: 'utf8' });
writeFileSync(scratch + 'vitest.log', `${vitest.stdout || ''}${vitest.stderr || ''}\nVITEST_EXIT=${vitest.status}\n`);
