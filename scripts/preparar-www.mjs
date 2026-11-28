// Copia la app web a www/ (lo que empaqueta Capacitor) y añade el puente de Capacitor.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
const www = 'www';
rmSync(www, { recursive: true, force: true });
mkdirSync(www);
for (const f of ['index.html', 'manifest.webmanifest']) copyFileSync(f, `${www}/${f}`);
for (const d of ['css', 'js', 'iconos']) cpSync(d, `${www}/${d}`, { recursive: true });
copyFileSync('node_modules/@capacitor/core/dist/capacitor.js', `${www}/js/capacitor.js`);
let html = readFileSync(`${www}/index.html`, 'utf8');
html = html.replace('<script src="js/alimentos.js"></script>', '<script src="js/capacitor.js"></script>\n<script src="js/alimentos.js"></script>');
html = html.replace(/<link rel="manifest"[^>]*>\n/, '');
writeFileSync(`${www}/index.html`, html);
console.log('www/ listo');
