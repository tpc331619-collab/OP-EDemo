import fs from 'node:fs';
import path from 'node:path';

const docName = process.argv[2] || 'visitor-proxy';
const outName = process.argv[3] || `${docName}-offline.html`;

const html = fs.readFileSync('index.html', 'utf8');
const css = fs.readFileSync('style.css', 'utf8');
const dataJs = fs.readFileSync(path.join('manuals', `${docName}.js`), 'utf8');
const appJs = fs.readFileSync('app.js', 'utf8');

// 避免內嵌 JS 中出現 </script> 意外截斷標籤
const safeScript = (code) => code.replace(/<\/script>/gi, '<\\/script>');

let single = html.replace(
  '<link rel="stylesheet" href="style.css" />',
  `<style>\n${css}\n    </style>`
);

single = single.replace(
  /<!--[\s\S]*?-->\s*<script>[\s\S]*?<\/script>/,
  `<script>\n${safeScript(dataJs)}\n    </script>\n    <script>\n${safeScript(appJs)}\n    </script>`
);

fs.mkdirSync('dist', { recursive: true });
const outPath = path.join('dist', outName);
fs.writeFileSync(outPath, single, 'utf8');
console.log(`已產生單一離線檔: ${outPath}`);
