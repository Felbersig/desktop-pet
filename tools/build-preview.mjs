// Builds tools/preview.html: a standalone gallery (all code inlined) you can open anywhere.
// Usage: npm run preview
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const sources = ['src/renderer/sprites.js', 'src/renderer/items.js', 'src/renderer/pet.js', 'tools/gallery.js'];
const scripts = sources
  .map((f) => `<script>/* ${f} */\n${fs.readFileSync(path.join(root, f), 'utf8').replace(/<\/script/gi, '<\\/script')}\n</script>`)
  .join('\n');

const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Clawd — galerie</title>
<style>
  body { margin: 0; padding: 16px 20px 40px; background: #2b3542; color: #f3eee7; font: 14px/1.3 Consolas, monospace; }
  h1 { margin: 0 0 4px; font-size: 22px; color: #e7987c; }
  p.sub { margin: 0 0 8px; color: #9aa3ad; }
  h2 { margin: 22px 0 10px; font-size: 16px; color: #f4c142; font-weight: normal; letter-spacing: 1px; text-transform: uppercase; }
  .grid { display: flex; flex-wrap: wrap; gap: 10px; }
  .cell { width: 168px; background: #3b4a5c; border-radius: 6px; padding: 4px 4px 8px; text-align: center; }
  .cell:nth-child(even) { background: #e9eef3; color: #222; }
  .cell canvas { display: block; margin: 0 auto 4px; image-rendering: pixelated; max-width: 160px; }
  .cell span { font-size: 12px; }
</style>
</head>
<body>
<h1>Clawd — galerie des animations et accessoires</h1>
<p class="sub">Généré par <code>npm run preview</code> depuis le code du pet.</p>
${scripts}
</body>
</html>
`;
fs.writeFileSync(path.join(root, 'tools', 'preview.html'), html);
console.log('tools/preview.html written');
