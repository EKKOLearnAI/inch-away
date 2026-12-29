import assert from 'node:assert/strict'
import { chromium } from '../segment-02/node_modules/playwright-core/index.mjs'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] })
const url = new URL('index.html?test', import.meta.url)
const issues = []
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      offline: true,
      viewport: touch ? { width: 390, height: 844 } : { width: 1366, height: 800 },
      isMobile: touch,
      hasTouch: touch,
    })
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) issues.push(r.url())
    })
    page.on('pageerror', (e) => issues.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') issues.push(m.text().slice(0, 480))
    })
    const button = (s) => page.locator(s)[touch ? 'tap' : 'click']()
    const selected = () => page.locator('nav button[aria-current]').textContent()
    const shot = () => page.evaluate(() => exhibit.renderer.domElement.toDataURL('image/webp', 0.5).length)
    const getZoom = () => page.evaluate(() => exhibit.camera.zoom)
    const ready = () => page.waitForFunction(() => window.ready)
    await page.goto(url.href)
    await ready()
    assert.equal(await selected(), '枫下小径')
    assert.equal(
      await page.locator('nav img').evaluateAll((imgs) => imgs.filter((i) => i.naturalWidth > 0).length),
      17,
    )
    console.log(touch ? '触屏模拟' : '桌面', Math.round(await page.evaluate(() => performance.now())), 'ms')
    if (!touch) {
      const rows = await page.evaluate(() => {
        const test = []
        for (const [i, item] of exhibit.all.entries()) {
          for (let v = 0; v < 3; v++) {
            exhibit.open(i, v)
            const { renderer, camera, model } = exhibit
            let maxX = 0,
              maxY = 0
            model.traverse((o) => {
              if (!o.geometry) return
              const v = o.position.clone(),
                p = o.geometry.attributes.position
              for (let j = 0; j < p.count; j += 23) {
                v.fromBufferAttribute(p, j).applyMatrix4(o.matrixWorld).project(camera)
                maxX = Math.max(maxX, Math.abs(v.x))
                maxY = Math.max(maxY, Math.abs(v.y))
              }
            })
            test.push([
              item.name,
              v,
              renderer.info.render.triangles,
              maxX,
              maxY,
              renderer.getContext().isContextLost(),
            ])
          }
        }
        return test
      })
      assert.equal(rows.length, 51)
      for (const row of rows)
        assert.ok(row[2] > 1000 && row[3] < 1 && row[4] < 1 && !row[5], JSON.stringify(row))
      console.log('全部 51 个视图可见，几何体在取景范围内')
      await button('#section button:first-child')
    }
    await button('nav button:nth-child(8)')
    assert.equal(await selected(), '红伞菇')
    assert.ok((await shot()) > 3600)
    await button('#versions button:nth-child(2)')
    await button('#pick')
    await page.reload()
    await ready()
    assert.equal(await selected(), '红伞菇')
    assert.equal(await page.locator('#versions [aria-pressed=true]').textContent(), 'B 版')
    assert.equal(await page.locator('#pick').getAttribute('aria-pressed'), 'true')
    // Simulate clipboard access without touching the user's real clipboard.
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (s) => {
            window.savedList = s
          },
        },
      }),
    )
    await button('#copy')
    assert.equal(await page.evaluate(() => window.savedList), '红伞菇 B 版')
    await button('nav button:nth-child(4)')
    await button('#pick')
    await button('#copy')
    assert.equal(await page.evaluate(() => window.savedList), '卷芽山蕨 A 版、红伞菇 B 版')
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: null }))
    await button('#copy')
    assert.equal(await page.locator('dialog[open] textarea').inputValue(), '卷芽山蕨 A 版、红伞菇 B 版')
    await button('dialog button')
    await button('#pick')
    await button('nav button:nth-child(8)')
    assert.equal(await page.locator('#versions [aria-pressed=true]').textContent(), 'B 版')
    for (const i of [2, 3, 1]) {
      await button('#finish button:nth-child(' + i + ')')
      assert.equal(
        await page.evaluate(() => exhibit.model.children[0].material.type),
        i === 3 ? 'MeshBasicMaterial' : 'MeshStandardMaterial',
      )
    }
    for (const v of ['阴天', '夕照', '晨光']) {
      await page.selectOption('.light select', { label: v })
      assert.equal(await page.locator('#lightText').textContent(), v)
    }
    await button('#soil')
    assert.equal(await page.evaluate(() => exhibit.land.visible), false)
    await button('#auto')
    assert.equal(await page.evaluate(() => exhibit.scene.getObjectByName('Acorn ekko666').visible), true)
    await button('#plus')
    assert.ok((await getZoom()) > 1)
    await button('#home')
    assert.equal(await getZoom(), 1)
    const before = await page.evaluate(() => exhibit.camera.position.x)
    await button('#orbit')
    await page.waitForTimeout(250)
    await button('#orbit')
    assert.notEqual(await page.evaluate(() => exhibit.camera.position.x), before)
    const stage = await page.locator('#view').boundingBox(),
      x = stage.x + stage.width * 0.5,
      y = stage.y + stage.height * 0.5
    const getPos = () => page.evaluate(() => exhibit.camera.position.toArray())
    const pos = await getPos()
    if (touch) {
      const cdp = await page.context().newCDPSession(page)
      const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
      await send('touchStart', [{ x, y }])
      for (let i = 1; i <= 4; i++) await send('touchMove', [{ x: x - 18 * i, y: y - 6 * i }])
      await send('touchEnd', [])
      assert.notDeepEqual(await getPos(), pos)
      await send('touchStart', [
        { x: x - 28, y, id: 1 },
        { x: x + 28, y, id: 2 },
      ])
      await send('touchMove', [
        { x: x - 63, y, id: 1 },
        { x: x + 63, y, id: 2 },
      ])
      await send('touchEnd', [])
      assert.ok((await getZoom()) > 1)
    } else {
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + 97, y + 20, { steps: 4 })
      await page.mouse.up()
      assert.notDeepEqual(await getPos(), pos)
      await page.mouse.wheel(0, -120)
      await page.waitForTimeout(60)
      assert.ok((await getZoom()) > 1)
    }
    await button('#section button:last-child')
    assert.equal(await selected(), '林地老橡')
    assert.equal(await page.locator('nav button:visible').count(), 7)
    const oak = await page.evaluate(() => {
      const leaf = exhibit.model.getObjectByName('leaf').geometry.attributes.position
      document.querySelector('#auto').click()
      const wheel = 2 * exhibit.scene.getObjectByName('Acorn ekko666').tyreRadius
      const lengths = []
      for (let p = 0; p < leaf.count; p += 27) {
        lengths.push(
          Math.hypot(
            leaf.getX(p + 24) - leaf.getX(p),
            leaf.getY(p + 24) - leaf.getY(p),
            leaf.getZ(p + 24) - leaf.getZ(p),
          ),
        )
      }
      document.querySelector('#auto').click()
      return {
        wheel,
        count: lengths.length,
        longest: Math.max(...lengths),
        oversized: lengths.filter((l) => l > wheel).length,
      }
    })
    console.log('老橡 A 叶片实测', oak)
    assert.ok(oak.wheel > 0 && oak.count > 5000 && oak.oversized === 0 && oak.longest < oak.wheel * 0.5)
    await page.selectOption('#habitat', 'bank')
    await page.selectOption('#age', 'old')
    await button('#trunk')
    assert.ok((await getZoom()) > 1)
    await button('#trunk')
    await button('#pick')
    await page.reload()
    await ready()
    assert.equal(await page.locator('#habitat').inputValue(), 'bank')
    assert.equal(await page.locator('#age').inputValue(), 'old')
    assert.equal(await page.locator('#pick').getAttribute('aria-pressed'), 'true')
    await page.selectOption('#habitat', 'edge')
    await page.selectOption('#age', 'mature')
    assert.equal(await page.locator('#pick').getAttribute('aria-pressed'), 'false')
    await button('nav button:nth-child(16)')
    assert.equal(await selected(), '迎风山松')
    await button('#versions button:nth-child(2)')
    await button('#stand')
    const shape = () =>
      page.evaluate(() =>
        exhibit.model.children.map((o) => {
          // Only local coordinates of wood contribute. Rotation, scale and leaf colour cannot pass this check.
          let hash = 0
          o.traverse((m) => {
            if (!m.isMesh || !['branches', 'bark', 'paper', 'stem'].includes(m.name)) return
            for (const n of m.geometry.attributes.position.array)
              hash = (Math.imul(31, hash) + ((n * 1e5) | 0)) | 0
          })
          return [o.userData.site, o.userData.variant, hash]
        }),
      )
    const old = await shape()
    assert.equal(old.length, 5)
    assert.equal(new Set(old.map((t) => t[2])).size, 5)
    assert.ok(old.every((t) => t[1] === 1))
    await button('#bare')
    assert.equal(await page.evaluate(() => exhibit.model.getObjectByName('needle').visible), false)
    assert.equal(await page.evaluate(() => exhibit.model.getObjectByName('bark').visible), true)
    await button('#bare')
    assert.equal(await page.evaluate(() => exhibit.model.getObjectByName('needle').visible), true)
    await button('#pick')
    await page.reload()
    await ready()
    assert.deepEqual(await shape(), old)
    assert.equal(await page.locator('#stand').getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('#pick').getAttribute('aria-pressed'), 'true')
    if (!touch) {
      const stats = await page.evaluate(() => {
        const stats = []
        for (const [i, item] of exhibit.all.entries()) {
          if (!item.tree) continue
          for (let v = 0; v < 3; v++) {
            exhibit.open(i, v, true)
            const codes = []
            for (const tree of exhibit.model.children) {
              let hash = 0
              tree.traverse((o) => {
                if (!o.geometry) return
                const p = o.geometry.attributes.position.array
                for (let k = 0; k < p.length; k += 17) {
                  if (!Number.isFinite(p[k])) throw Error(item.id)
                  if (['bark', 'paper', 'branches', 'stem'].includes(o.name))
                    hash = (Math.imul(31, hash) + ((p[k] * 1e5) | 0)) | 0
                }
              })
              codes.push(hash)
            }
            stats.push([item.id, v, new Set(codes).size, exhibit.renderer.getContext().isContextLost()])
          }
        }
        return stats
      })
      assert.equal(stats.length, 21)
      assert.ok(stats.every((row) => row[2] === 5 && !row[3]))
      console.log('21 组林地均有五套不同的局部枝干坐标，重新载入后树形一致')
      await button('nav button:nth-child(16)')
    }
    await button('#single')
    assert.equal(await page.evaluate(() => exhibit.model.userData.id), 'pine')
    for (const [width, height] of touch
      ? [
          [320, 568],
          [844, 390],
          [568, 320],
        ]
      : [
          [1080, 640],
          [768, 1024],
        ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(100)
      const checks = await page.evaluate(() => [
        document.body.scrollWidth <= innerWidth,
        document.querySelector('#view').clientHeight > 152,
        ...['header', 'footer', '.variants', '.row', '.titleRow'].map((q) => {
          const a = document.querySelector(q)
          return a.scrollWidth <= a.clientWidth + 1
        }),
      ])
      assert.ok(checks.every(Boolean), JSON.stringify({ width, height, checks }))
      assert.ok(
        await page.evaluate(() => {
          const p = document.querySelector('#growth').getBoundingClientRect(),
            q = document.querySelector('.zoom').getBoundingClientRect()
          return p.right < q.left && p.bottom <= innerHeight
        }),
        width + ' 生境面板',
      )
    }
    await button('#section button:first-child')
    await button('nav button:nth-child(8)')
    assert.equal(await selected(), '红伞菇')
    assert.equal(await page.locator('#pick').getAttribute('aria-pressed'), 'true')
    console.log('触控或鼠标旋转、缩放、光照、材质、选版记忆及多尺寸显示通过')
    await page.close()
  }
  assert.deepEqual(issues, [])
} finally {
  await browser.close()
}
