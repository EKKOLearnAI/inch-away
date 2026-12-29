import { build } from '../segment-02/node_modules/esbuild/lib/main.js'
import { chromium } from '../segment-02/node_modules/playwright-core/index.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const sources = {
  sky: 'autumn_forest_04_1k.hdr',
  earth: 'mud_forest_diff_1k.jpg',
  mud: 'brown_mud_02_diff_2k.jpg',
  rock: 'mossy_rock_diff_1k.jpg',
  rockN: 'mossy_rock_nor_gl_1k.jpg',
  bark: 'bark_brown_02_diff_1k.jpg',
  barkN: 'bark_brown_02_nor_gl_1k.jpg',
}
const assets = {}
for (const [key, file] of Object.entries(sources)) {
  const data = await readFile('../segment-02/maps/' + file)
  assets[key] =
    'data:' +
    (key === 'sky' ? 'application/octet-stream' : 'image/jpeg') +
    ';base64,' +
    data.toString('base64')
}
const {
  outputFiles: [js],
} = await build({
  absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
  entryPoints: ['main.ts'],
  nodePaths: ['../segment-02/node_modules'],
  alias: { three: 'three' },
  bundle: true,
  write: false,
  target: 'es2020',
  minify: true,
})
const license = await readFile('../segment-02/THREE-LICENSE.txt', 'utf8')
const html = (await readFile('viewer.html', 'utf8'))
  .replace('</head>', '<!-- ' + license + ' -->\n</head>')
  .replace('/* SOURCE */', () => js.text.replaceAll('</script', '<\\/script'))
async function output(thumbs) {
  await writeFile(
    'index.html',
    html.replace(
      '/* DATA */',
      () => 'window.pigments=' + JSON.stringify(assets) + ';window.thumbnails=' + JSON.stringify(thumbs),
    ),
  )
}
await output([])
if (!process.argv.includes('--draft')) {
  const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] })
  try {
    const p = await b.newPage({ offline: true, viewport: { width: 980, height: 770 } })
    p.on('pageerror', console.error)
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 900))
    })
    await p.goto(pathToFileURL(resolve('index.html')).href + '?test')
    await p.waitForFunction(() => window.ready)
    const images = await p.evaluate(() => {
      const { all, open, renderer, camera, render } = exhibit
      const cvs = document.createElement('canvas')
      cvs.width = cvs.height = 160
      const ctx = cvs.getContext('2d')
      return all.map((_, i) => {
        open(i, 0)
        if (i) document.querySelector('#soil').click()
        const side = Math.max(camera.top, camera.right)
        camera.top = camera.right = side
        camera.bottom = camera.left = -side
        camera.updateProjectionMatrix()
        renderer.setSize(368, 368, false)
        render()
        ctx.clearRect(0, 0, 160, 160)
        ctx.drawImage(renderer.domElement, 0, 0, 160, 160)
        return cvs.toDataURL('image/webp', 0.92)
      })
    })
    await output(images)
    console.log('已生成含 ' + images.length + ' 张实景图的单文件')
  } finally {
    await b.close()
  }
}
