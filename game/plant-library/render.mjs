// Offline stills and a silent turntable from the same meshes used by the viewer.
import { chromium } from '../segment-02/node_modules/playwright-core/index.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
const growth = process.argv.includes('--growth')
const trees = growth || process.argv.includes('--trees')
const out = fileURLToPath(
  new URL('../../demo-media/inch-away/plant-library/' + (growth ? 'growth-comparison/' : ''), import.meta.url),
)
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] })
try {
  const page = await browser.newPage({ viewport: { width: 1340, height: 880 }, offline: true })
  page.on('pageerror', console.error)
  await page.goto(new URL('index.html?test', import.meta.url).href)
  await page.waitForFunction(() => window.ready)
  if (trees) await page.evaluate(() => exhibit.open(15, 0, true))
  await page.screenshot({ path: out + (trees ? '树木图鉴.png' : '草木图鉴.png') })
  await page.evaluate(() => {
    const { renderer, camera, open, all, orbit, render } = exhibit
    const G = (w, h) => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d', { alpha: false })
      ctx.imageSmoothingQuality = 'high'
      return ctx
    }
    function sheet(ctx, w, h, flower) {
      const bg = ctx.createRadialGradient(0.54 * w, 0.56 * h, 1, 0.51 * w, 0.5 * h, w * 0.68)
      bg.addColorStop(0, flower ? '#b6c6b7' : '#fffef8')
      bg.addColorStop(1, flower ? '#829d90' : '#e7e9d9')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, w, h)
    }
    let middle, rad, baseView
    window.set = (i, v, w, h, stand = false, options) => {
      open(i, v, stand, options)
      middle = orbit.target.clone()
      rad = camera.position.clone().sub(middle).length()
      baseView = i > 10 ? Math.max(camera.top, (camera.right * h) / w) : camera.top
      renderer.setPixelRatio(1)
      renderer.setSize(w, h, false)
    }
    window.pose = (a, b, zoom = 1, y = 0, x = 0) => {
      const { width: w, height: h } = renderer.domElement
      const P = middle.clone()
      P.y += y
      P.x += x
      camera.position.setFromSphericalCoords(rad, Math.PI / 2 - b, a).add(P)
      camera.lookAt(P)
      camera.zoom = zoom
      camera.top = baseView
      camera.bottom = -baseView
      camera.right = (baseView * w) / h
      camera.left = -camera.right
      camera.updateProjectionMatrix()
      render()
      return renderer.domElement
    }
    const W = 426,
      H = 425
    window.grid = () => {
      const ctx = G(W * 5, H * 2)
      all.slice(1, 11).forEach(({ name }, n) => {
        const i = n + 1
        ctx.save()
        ctx.translate((n % 5) * W, Math.floor(n / 5) * H)
        sheet(ctx, W, H, i === 5 || i === 6)
        set(i, 0, 840, 840)
        const tilt = [0, 0.34, 0.4, 0.44, 0.72, 0.56, 0.32, 0.12, 0.45, 0.54, 0.15][i]
        const zoom = [0, 0.94, 1, 0.78, 0.94, 0.94, 1, 1, 0.81, 0.98, 0.93][i]
        const view = pose(i === 7 ? 0.14 : 0.38, tilt, zoom)
        ctx.drawImage(view, 12, -1, W - 24, W - 24)
        ctx.font = '600 23px "Songti SC",serif'
        ctx.fillStyle = i === 5 || i === 6 ? '#152d23' : '#294133'
        ctx.textAlign = 'center'
        ctx.fillText(name, W * 0.5, H - 19)
        ctx.restore()
      })
      return ctx.canvas.toDataURL('image/png').split(',')[1]
    }
    const list = all.map((item, i) => ({ ...item, i })).filter((t) => t.tree && t.id !== 'maple')
    const paper = (ctx, w, h, i) => {
      const bg = ctx.createRadialGradient(0.51 * w, 0.59 * h, 0, 0.51 * w, 0.48 * h, w * 0.75)
      const pair =
        i === 16 ? ['#f0f7f9', '#bacedb'] : i === 13 ? ['#fffdf6', '#e0e5d9'] : ['#fffef5', '#e7e9db']
      bg.addColorStop(0, pair[0])
      bg.addColorStop(1, pair[1])
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, w, h)
    }
    window.treesheet = (kind) => {
      const grouping = kind === 'grove' || kind === 'pine',
        abc = kind === 'abc'
      const cols = kind === 'pine' ? 1 : grouping ? 2 : 3,
        rows = kind === 'pine' ? 1 : abc ? 6 : grouping ? 3 : 2
      const W = kind === 'pine' ? 1600 : grouping ? 1152 : abc ? 520 : 700,
        H = grouping ? W * 0.5625 : W
      const ctx = G(W * cols, H * rows)
      for (let n = 0; n < cols * rows; n++) {
        const { i, name } = list[kind === 'pine' ? 4 : abc ? Math.floor(n / 3) : n],
          v = abc ? n % 3 : 0
        ctx.save()
        ctx.translate((n % cols) * W, Math.floor(n / cols) * H)
        paper(ctx, W, H, i)
        set(i, v, grouping ? 1824 : 1296, grouping ? 1026 : 1296, grouping)
        const img = pose(grouping ? 0.111 : 0.375, grouping ? 0.228 : 0.16, grouping ? 1.065 : 1.055)
        ctx.drawImage(img, 0, -H * (grouping ? 0.024 : 0.034), W, H)
        ctx.fillStyle = '#233e2c'
        ctx.font = '600 ' + Math.round(H * 0.052) + 'px "Songti SC",serif'
        ctx.textAlign = 'center'
        const suffix = kind === 'pine' ? '    /    A 版 · 同种五株' : abc ? '    ' + 'ABC'[v] + ' 版' : ''
        ctx.fillText(name + suffix, W / 2, H * 0.953)
        ctx.restore()
      }
      return ctx.canvas.toDataURL('image/png').split(',')[1]
    }
    window.compare = () => {
      const ctx = G(1600, 1560)
      set(11, 0, 2064, 1050, true)
      for (let n = 0; n < 2; n++) {
        ctx.save()
        ctx.translate(0, n * 780)
        if (n === 1) document.querySelector('#bare').click()
        paper(ctx, 1600, 780, 11)
        const img = pose(0.18, 0.224, 1.035)
        ctx.drawImage(img, 0, 9, 1600, 814)
        ctx.fillStyle = '#173525'
        ctx.font = '600 40px "Songti SC",serif'
        ctx.fillText(n ? '只看枝干' : '林地老橡', 61, 74)
        ctx.font = '500 25px "PingFang SC",sans-serif'
        ctx.fillText(n ? '相同位置与角度' : 'A 版  /  同种五株', 63, 118)
        ctx.restore()
      }
      return ctx.canvas.toDataURL('image/png').split(',')[1]
    }
    const movie = G(1280, 800)
    const scenes = [
      [0, -0.28, 0.72, 0.24, 0.44, 1, 1.03, 0],
      [1, 0.02, 1.22, 0.28, 0.11, 1.05, 1.45, 0.1],
      [2, 0.52, -0.54, 0.27, 0.14, 1.06, 1.69, 0.28],
      [3, -0.51, 0.82, 0.42, 0.26, 0.96, 1.11, 0.11],
      [4, 0.76, -0.39, 0.59, 0.98, 1, 0.99, 0.034],
      [5, 0.23, 1.44, 0.52, 0.36, 1.02, 1.43, 0.17],
      [6, 1.14, 0.06, -0.11, 0.35, 1.04, 1.24, 0.1],
      [7, -0.31, 0.66, 0.37, -0.21, 1.03, 1.17, 0.08],
      [8, -0.44, 0.83, 0.48, 0.25, 0.99, 1.12, 0.05],
      [9, 0.83, -0.52, 0.53, 0.2, 1.06, 1.23, 0.142],
      [10, -0.74, 0.48, 0.21, 0.08, 1.01, 0.97, 0.04],
      [0, 0.87, 0.16, 0.12, 0.39, 1.55, 1, -0.69],
    ]
    const trees = [
      [15, true, -0.4, 0.36, 0.186, 0.31],
      [11, false, -0.55, 0.69, 0.1, 0.24],
      [12, false, 0.78, -0.49, 0.18, 0.34],
      [13, false, -0.56, 0.66, 0.12, 0.22],
      [14, false, 1.18, -0.19, 0.22, 0.11],
      [15, false, -0.83, 0.52, 0.26, 0.064],
      [16, false, 0.76, -0.62, 0.11, 0.28],
      [11, true, -0.36, 0.18, 0.14, 0.27],
      [11, true, 0.18, 0.44, 0.27, 0.19],
      [14, true, -0.33, 0.32, 0.12, 0.22],
    ]
    const study = [
      [11, false, -0.34, 0.18, 0.11, 0.18, 'edge', 'mature', '林缘 · 成树'],
      [11, false, 0.18, 0.55, 0.18, 0.22, 'shade', 'mature', '密林 · 成树'],
      [11, false, 0.55, 0.09, 0.22, 0.13, 'ridge', 'mature', '风口 · 成树'],
      [11, false, 0.09, 0.29, 0.13, 0.21, 'bank', 'old', '溪岸 · 老树'],
      [11, false, 0.29, 0.81, 0.21, 0.18, 'bank', 'old', '溪岸 · 树皮与苔藓', true],
      [12, false, 0.73, -0.26, 0.19, 0.32, 'bank', 'mature', '溪岸 · 成树'],
      [13, false, -0.48, 0.31, 0.12, 0.22, 'edge', 'mature', '林缘 · 成树'],
      [14, false, 0.92, 0.13, 0.22, 0.11, 'shade', 'mature', '密林 · 成树'],
      [15, false, -0.56, 0.37, 0.25, 0.09, 'ridge', 'old', '风口 · 老树'],
      [16, false, 0.57, -0.41, 0.11, 0.27, 'ridge', 'mature', '风口 · 成树'],
      [10, false, -0.41, 0.38, 0.24, 0.12, 'edge', 'mature', '林缘 · 成树'],
      [11, true, -0.34, 0.28, 0.14, 0.24, 'edge', 'mature', '林缘 · 同版五株'],
    ]
    window.treeframe = (n, f, growth) => {
      const [i, stand, a, b, c, d, habitat, age, caption, near] = (growth ? study : trees)[n]
      if (f === 0) {
        set(i, 0, 1600, 1000, stand, growth ? { habitat, age } : undefined)
        if (near) {
          middle.set(0, 0.84, 0)
          baseView = 1.23
        }
        const bare = document.querySelector('#bare')
        if ((bare.getAttribute('aria-pressed') === 'true') !== (!growth && n === 7)) bare.click()
      }
      const t = f * f * (3 - 2 * f)
      const img = pose(a + (b - a) * f, c + (d - c) * t, stand ? 1.01 : 1 + 0.045 * t)
      const ctx = movie,
        w = 1280,
        h = 800
      paper(ctx, w, h, i)
      ctx.drawImage(img, 0, near ? 0 : stand ? 20 : 12, w, h)
      if (near) {
        ctx.fillStyle = 'rgba(255,254,245,.87)'
        ctx.fillRect(23, 23, 326, 97)
      }
      ctx.fillStyle = '#1d382b'
      ctx.font = '600 31px "Songti SC",serif'
      ctx.fillText(all[i].name, 42, 63)
      ctx.font = '500 19px "PingFang SC",sans-serif'
      ctx.fillText(
        '一寸远方   /   ' +
          (caption ?? (stand ? (n === 7 ? '同版五株 · 枝干' : '同版五株 · 成林') : '单株 · A 版')),
        42,
        96,
      )
      return ctx.canvas.toDataURL('image/jpeg', 0.94).split(',')[1]
    }
    window.frame = (n, f) => {
      const [i, a, b, lo, hi, wide, narrow, up] = scenes[n]
      if (!f) set(i, 0, 1600, 1000)
      const t = 0.5 - 0.5 * Math.cos(Math.PI * f)
      const y = n === 11 ? up * (1 - t) : up * t
      const img = pose(a + (b - a) * f, lo + (hi - lo) * t, wide + (narrow - wide) * t, y)
      const ctx = movie,
        w = 1280,
        h = 800
      sheet(ctx, w, h, i === 5 || i === 6)
      ctx.drawImage(img, 0, 0, w, h)
      ctx.fillStyle = '#1d382b'
      ctx.font = '600 32px "Songti SC",serif'
      ctx.fillText(all[i].name, 46, 86)
      ctx.font = '500 19px "PingFang SC",sans-serif'
      ctx.fillText('一寸远方    /    草木图鉴', 46, 121)
      return ctx.canvas.toDataURL('image/jpeg', 0.945).split(',')[1]
    }
  })
  const save = async (file, fn, arg) =>
    writeFile(out + file, Buffer.from(await page.evaluate(fn, arg), 'base64'))
  if (trees) {
    if (!process.argv.includes('--only-film')) {
      for (const [k, title] of [
        ['new', '六种新树'],
        ['abc', '十八种树形'],
        ['grove', '同种成林'],
        ['pine', '迎风山松-同版五棵'],
      ]) {
        await save(title + '.png', (k) => treesheet(k), k)
      }
      await save('老橡-同版五棵枝干对照.png', () => compare())
    }
  } else await save('草木十景.png', () => grid())
  const cuts = growth
    ? [3, 2, 2, 2, 3, 2, 2, 2, 2, 2, 2, 3]
    : trees
      ? [3, 2, 2, 2, 2, 2, 2, 2, 2, 3]
      : [3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3]
  if (process.argv.includes('--film')) {
    const fps = 30
    const ff = spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-vcodec',
        'mjpeg',
        '-framerate',
        String(fps),
        '-i',
        'pipe:0',
        '-an',
        '-c:v',
        'libx264',
        '-threads',
        '4',
        '-crf',
        '16',
        '-movflags',
        'faststart',
        '-pix_fmt',
        'yuv420p',
        out + (growth ? '一寸远方-树木精修.mp4' : trees ? '一寸远方-树木审样.mp4' : '一寸远方-草木审样.mp4'),
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    )
    const done = once(ff, 'close')
    try {
      for (let n = 0; n < cuts.length; n++) {
        const frames = cuts[n] * fps
        for (let j = 0; j < frames; j++) {
          const str = await page.evaluate(
            ([n, t, trees, growth]) => (trees ? treeframe(n, t, growth) : frame(n, t)),
            [n, j / (frames - 1), trees, growth],
          )
          if (!ff.stdin.write(Buffer.from(str, 'base64'))) await once(ff.stdin, 'drain')
        }
        console.log('完成镜头', n + 1)
      }
    } finally {
      ff.stdin.end()
    }
    const [code] = await done
    if (code) throw Error('视频导出失败')
  } else if (process.argv.includes('--test-frames')) {
    for (let i = 0; i < 12; i++) {
      await save('镜头' + i + '.jpg', (n) => frame(n, 0), i)
      await save('尾帧' + i + '.jpg', (n) => frame(n, 1), i)
    }
  }
} finally {
  await browser.close()
}
