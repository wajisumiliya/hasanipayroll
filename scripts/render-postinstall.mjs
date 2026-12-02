import { spawnSync } from 'node:child_process';

if (process.env.RENDER === 'true') {
  const result = spawnSync('bash', ['scripts/render-build-web.sh'], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
