import { build } from 'esbuild';
import { readFile, writeFile, readdir } from 'node:fs/promises';
const sounds = {
  birds: 'data:audio/mp4;base64,' + (await readFile('src/birds.m4a')).toString('base64'),
};
const assets = {};
for (const name of await readdir('maps')) {
  if (!/\.(jpg|hdr)$/.test(name)) continue;
  const mime = name.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream';
  assets[name.replace(/_\dk\.(jpg|hdr)$/, '')] =
    'data:' + mime + ';base64,' + (await readFile('maps/' + name)).toString('base64');
}
const {
  outputFiles: [bundle],
} = await build({
  nodePaths: ['./node_modules'],
  // 让分集和 shared 从同一处解析 Three.js，避免重复打入网页端依赖。
  alias: { three: 'three' },
  entryPoints: ['src/main.ts'],
  define: { __APP_SHELL__: 'false' },
  minify: true,
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2020',
});
const license = await readFile('THREE-LICENSE.txt', 'utf8');
const html = (await readFile('src/index.html', 'utf8')).replace('</head>', '<!-- ' + license + ' -->\n</head>');
await writeFile(
  'index.html',
  html
    .replace('/*SOUNDS*/', () => JSON.stringify(sounds))
    .replace('/*ASSETS*/', () => JSON.stringify(assets))
    .replace('/*SCRIPT*/', () => bundle.text.replaceAll('</script', '<\\/script')),
);
