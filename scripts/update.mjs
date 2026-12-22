import { spawnSync } from 'node:child_process';

// Fuentes independientes; cada falla conserva los datos previos. Google Sheets ya no se sincroniza.
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
let failed = false;
for (const task of ['data:refresh', 'monetary:refresh', 'combustibles:refresh', 'ipconline:refresh']) {
  const args = ['run', task];
  if (process.argv.includes('--full') && task !== 'ipconline:refresh') args.push('--', '--full');
  const result = spawnSync(npm, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0 || result.error) { failed = true; console.error(`${task}: actualización con errores; se conservan datos previos.`); }
}
process.exitCode = failed ? 1 : 0;
