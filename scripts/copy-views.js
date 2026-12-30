import { cpSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const src = join(root, 'src/client/views');
const dest = join(root, 'web/js/views');

mkdirSync(dest, { recursive: true });

for (const entry of readdirSync(src, { withFileTypes: true })) {
    if (entry.isDirectory()) {
        cpSync(join(src, entry.name), join(dest, entry.name), { recursive: true });
    }
}

console.log('Views copied → web/js/views/');
