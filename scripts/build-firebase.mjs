// Cross-platform: builds the Node server used by Firebase App Hosting (DEPLOY_TARGET=firebase).
import { spawnSync } from 'node:child_process';
const r = spawnSync('npx', ['astro', 'build'], { stdio: 'inherit', shell: true, env: { ...process.env, DEPLOY_TARGET: 'firebase' } });
process.exit(r.status ?? 1);
