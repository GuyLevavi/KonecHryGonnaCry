// Builds the standalone 3D Planet prototype (web/proto3d.html + web/js/proto3d.js).
// It is a separate page and never loaded by the main game.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

mkdirSync(join(root, 'web', 'js'), { recursive: true });

await build({
    entryPoints: [join(root, 'src/proto3d/planet.js')],
    bundle: true,
    format: 'iife',
    target: 'es2020',
    minify: !process.argv.includes('--dev'),
    outfile: join(root, 'web/js/proto3d.js'),
    logLevel: 'info',
});

copyFileSync(join(root, 'src/proto3d/proto3d.html'), join(root, 'web/proto3d.html'));
