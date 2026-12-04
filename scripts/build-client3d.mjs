// Compila el cliente 3D (repo mu-client-3d) dentro del front, antes de `astro build`:
//   - JS/CSS y config.json → public/jugar/
//   - index.html           → src/generated/jugar.html (lo entrega src/pages/jugar solo a admins)
//
// De dónde sale el código:
//   - CLIENT3D_REPO (ej. d3vh4n5/mu-client-3d) + GH_TOKEN de solo lectura: lo clona (Vercel).
//     CLIENT3D_REF elige rama o tag (default main).
//   - Si no, usa la carpeta hermana ../client-3d (local, con sus dependencias instaladas).
//   - CLIENT3D_SKIP=1 no compila nada (/jugar responde 503).
// CLIENT3D_API y CLIENT3D_SERIAL pasan tal cual al build del cliente (ver su README).
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const out = resolve(root, 'public/jugar');
const html = resolve(root, 'src/generated/jugar.html');

if (process.env.CLIENT3D_SKIP === '1') {
  console.log('[client3d] CLIENT3D_SKIP=1: no se compila el cliente 3D');
  process.exit(0);
}

const win = process.platform === 'win32';

function run(cmd, args, cwd, { quiet = false } = {}) {
  // En Windows npm es un .cmd y necesita shell: se citan los argumentos (las rutas tienen espacios).
  const r = win
    ? spawnSync([cmd, ...args.map((a) => (/[\s"]/.test(a) ? `"${a}"` : a))].join(' '), { cwd, stdio: quiet ? 'pipe' : 'inherit', shell: true })
    : spawnSync(cmd, args, { cwd, stdio: quiet ? 'pipe' : 'inherit' });
  if (r.status !== 0) {
    // Sin imprimir los argumentos: la URL de clone lleva el token.
    console.error(`[client3d] falló: ${cmd} ${args[0] ?? ''}`);
    if (quiet) console.error(String(r.stderr ?? '').replaceAll(process.env.GH_TOKEN || '\0', '***'));
    process.exit(r.status ?? 1);
  }
}

let dir;
const repo = process.env.CLIENT3D_REPO;
if (repo) {
  const token = process.env.GH_TOKEN;
  const ref = process.env.CLIENT3D_REF || 'main';
  if (!token) {
    console.error('[client3d] CLIENT3D_REPO está definido pero falta GH_TOKEN');
    process.exit(1);
  }
  dir = resolve(root, '.client3d');
  rmSync(dir, { recursive: true, force: true });
  console.log(`[client3d] clonando ${repo}@${ref}`);
  run('git', ['clone', '--depth', '1', '--branch', ref, `https://x-access-token:${token}@github.com/${repo}.git`, dir], root, { quiet: true });
  run('npm', ['ci', '--no-audit', '--no-fund'], dir);
} else if (existsSync(resolve(root, '../client-3d/package.json'))) {
  dir = resolve(root, '../client-3d');
  console.log(`[client3d] usando ${dir}`);
} else if (process.env.VERCEL) {
  console.error('[client3d] en Vercel hay que definir CLIENT3D_REPO y GH_TOKEN (o CLIENT3D_SKIP=1)');
  process.exit(1);
} else {
  console.warn('[client3d] no está ../client-3d ni CLIENT3D_REPO: /jugar va a responder 503');
  process.exit(0);
}

run('npm', ['run', 'build:front', '--', '--out', out, '--html', html], dir);
