import esbuild from 'esbuild'; import fs from 'fs';
const r = await esbuild.build({ entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'iife', write: false, target: ['safari16.4', 'chrome109', 'firefox115'], external: ['canvas', 'path2d', 'module', 'fs', 'http', 'https', 'url'], define: { 'import.meta.url': '"about:blank"' }, logLevel: 'error', charset: 'utf8' });
const dir = 'node_modules/pdfjs-dist/cmaps/', maps = {};
for (const f of fs.readdirSync(dir)) if (f.endsWith('.bcmap')) maps[f.slice(0, -6)] = fs.readFileSync(dir + f).toString('base64');
const esc = s => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const html = fs.readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => fs.readFileSync('src/style.css', 'utf8')).replace('/*CMAPS*/', () => 'globalThis.__CMAPS=' + JSON.stringify(maps)).replace('/*JS*/', () => esc(r.outputFiles[0].text));
fs.writeFileSync('index.html', html); console.log((html.length / 1e6).toFixed(2) + 'MB');
