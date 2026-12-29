// All panels use the same orthographic lens and world units. Optional argument is
// a previously built offline herbarium, used only for the before/after comparison.
import { chromium } from '../segment-02/node_modules/playwright-core/index.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const out = fileURLToPath(new URL('../../demo-media/inch-away/plant-library/growth-comparison/', import.meta.url))
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] })
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1270, height: 905 } })
  page.on('pageerror', console.error)
  async function load(file) {
    await page.goto(file + '?test#oak-1')
    await page.waitForFunction(() => window.ready)
    await page.evaluate(() => {
      const { camera, renderer, orbit, render, open } = exhibit
      window.canvas = (w, h) => {
        const el = document.createElement('canvas')
        el.width = w
        el.height = h
        const ctx = el.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        return ctx
      }
      window.picture = ({
        w,
        h,
        i = 11,
        habitat = 'edge',
        age = 'mature',
        near = false,
        stand = false,
        car = false,
        bare = false,
        focus = 0,
        half = 5.32,
      }) => {
        open(i, 0, stand, { habitat, age })
        for (const [id, wanted] of [
          ['auto', car],
          ['bare', bare],
        ]) {
          const b = document.querySelector('#' + id)
          if ((b.getAttribute('aria-pressed') === 'true') !== wanted) b.click()
        }
        const p = orbit.target.clone().set(focus, near ? 0.8 : stand ? 3.54 : 3.81, 0)
        camera.position.setFromSphericalCoords(18, near ? 1.363 : 1.407, near ? 0.39 : 0.295).add(p)
        camera.lookAt(p)
        camera.zoom = 1
        camera.top = near ? 1.12 : half
        camera.bottom = -camera.top
        camera.right = (camera.top * w) / h
        camera.left = -camera.right
        camera.updateProjectionMatrix()
        renderer.setPixelRatio(1)
        renderer.setSize((w * 1.42) | 0, (h * 1.42) | 0, false)
        render()
        const ctx = canvas(w, h)
        const grad = ctx.createRadialGradient(w * 0.48, h * 0.56, 0, w * 0.5, h * 0.5, w * 0.84)
        grad.addColorStop(0, '#fffff8')
        grad.addColorStop(1, '#e0e6d9')
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(renderer.domElement, 0, 0, w, h)
        return ctx.canvas.toDataURL('image/png')
      }
      window.board = async ({ samples, cols, w, h }) => {
        const ctx = canvas(w * cols, (h + 66) * Math.ceil(samples.length / cols))
        ctx.fillStyle = '#f9f8ef'
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
        for (const [n, sample] of samples.entries()) {
          const img = new Image()
          img.src = sample.data || picture({ ...sample, w, h })
          await img.decode()
          const x = w * (n % cols),
            y = Math.floor(n / cols) * (h + 66)
          ctx.drawImage(img, x, y)
          ctx.fillStyle = '#1c392a'
          ctx.font = '600 31px "Songti SC",serif'
          ctx.textAlign = 'center'
          ctx.fillText(sample.text, x + w / 2, y + h + 43)
        }
        return ctx.canvas.toDataURL('image/png').split(',')[1]
      }
    })
  }
  const old = []
  const w = 926,
    h = 770
  if (process.argv[2]) {
    await load(pathToFileURL(resolve(process.argv[2])).href)
    for (const near of [false, true])
      old.push(await page.evaluate((o) => picture(o), { w, h, near, car: !near }))
  }
  await load(new URL('index.html', import.meta.url).href)
  const save = async (name, cols, w, h, samples) =>
    writeFile(
      out + name + '.png',
      Buffer.from(await page.evaluate((o) => board(o), { samples, cols, w, h }), 'base64'),
    )
  if (old.length)
    await save('老橡精修前后', 2, w, h, [
      { text: '原版  ·  林地老橡 A', data: old[0] },
      { text: '新版  ·  林地老橡 A', car: true },
      { text: '原版  ·  树根与树皮', data: old[1] },
      { text: '新版  ·  树根与树皮', near: true },
    ])
  await save('老橡四种生境', 2, 950, 788, [
    { text: '林缘  ·  成树' },
    { text: '密林  ·  成树', habitat: 'shade' },
    { text: '风口  ·  成树', habitat: 'ridge', focus: 1.31 },
    { text: '溪岸  ·  成树', habitat: 'bank' },
  ])
  await save('老橡树龄', 3, 850, 820, [
    { text: '幼树', age: 'young' },
    { text: '成树' },
    { text: '老树', age: 'old' },
  ])
  await save('溪岸老橡', 1, 1584, 946, [
    { text: '溪岸老橡  ·  断枝、树皮与苔藓', age: 'old', habitat: 'bank', near: true },
  ])
  await save('同版老橡成林', 1, 1680, 780, [
    { text: '林缘  ·  同版五株', stand: true, car: true, half: 6 },
    { text: '密林  ·  同版五株', stand: true, car: true, habitat: 'shade', half: 6 },
  ])
} finally {
  await browser.close()
}
