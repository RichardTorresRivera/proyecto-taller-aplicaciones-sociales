import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const destino = join(process.env.RUNNER_TEMP, 'paquete-api');
const paquete = JSON.parse(readFileSync('api/package.json', 'utf8'));
if (paquete.main !== 'dist/index.js') {
  throw new Error('El contrato Functions v4 exige main=dist/index.js; revisar la integracion del API.');
}
const symlinkRaiz = resolve('api/node_modules/proyecto-taller-aplicaciones-sociales');
rmSync(destino, { recursive: true, force: true });
mkdirSync(destino, { recursive: true });
cpSync('api/dist', join(destino, 'dist'), { recursive: true });
cpSync('api/host.json', join(destino, 'host.json'));
cpSync('api/node_modules', join(destino, 'node_modules'), {
  recursive: true,
  filter: (origen) => resolve(origen) !== symlinkRaiz,
});
const dependencias = { ...paquete.dependencies };
delete dependencias['proyecto-taller-aplicaciones-sociales'];
writeFileSync(
  join(destino, 'package.json'),
  JSON.stringify({ ...paquete, dependencies: dependencias, scripts: {}, devDependencies: {} }),
);
execFileSync('npm', ['prune', '--omit=dev', '--ignore-scripts'], { cwd: destino, stdio: 'inherit' });
