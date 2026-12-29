import { fileURLToPath } from 'node:url'
import { build } from '../segment-02/node_modules/esbuild/lib/main.js'
import { chromium } from '../segment-02/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
const {
  outputFiles: [js],
} = await build({
  absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
  entryPoints: ['plants.ts'],
  nodePaths: ['../segment-02/node_modules'],
  bundle: true,
  write: false,
  globalName: 'plants',
})
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ offline: true })
  await page.addScriptTag({ content: js.text })
  const growth = await page.evaluate((full) => {
    const { specimens, specimen } = plants
    const cases = []
    for (const item of specimens.filter((item) => item.tree)) {
      let branches = 0,
        maxRatio = 0
      const samples = []
      const scenarios = [
        [0, 'edge', 'mature'],
        [1, 'edge', 'mature'],
        [2, 'edge', 'mature'],
        [0, 'shade', 'mature'],
        [0, 'bank', 'old'],
        [0, 'ridge', 'young'],
        [0, 'edge', 'young'],
        [0, 'edge', 'old'],
      ]
      if (full) {
        for (const v of [0, 1, 2])
          for (const habitat of ['edge', 'shade', 'ridge', 'bank'])
            for (const age of ['young', 'mature', 'old']) {
              if (!scenarios.some(([x, h, a]) => v === x && h === habitat && a === age))
                scenarios.push([v, habitat, age])
            }
      }
      for (const [v, habitat, age] of scenarios) {
        const audit = []
        const tree = specimen(item.id, {}, v, true, 0, { habitat, age, audit })
        if (!audit.length) throw Error('缺少分枝数据')
        let maxY = -Infinity,
          lo = Infinity,
          hi = -Infinity
        tree.traverse((o) => {
          if (!o.geometry) return
          if (full) {
            for (const a of Object.values(o.geometry.attributes))
              if (!a.array.every(Number.isFinite)) throw Error('无效网格 ' + [item.id, v, habitat, age])
          }
          o.geometry.computeBoundingBox()
          const box = o.geometry.boundingBox
          maxY = Math.max(maxY, box.max.y)
          lo = Math.min(lo, box.min.x)
          hi = Math.max(hi, box.max.x)
        })
        for (const b of audit) {
          if (
            !(
              b.limit > 0 &&
              b.R > 0 &&
              b.R < b.limit &&
              b.tipR <= b.R &&
              b.u >= 0 &&
              b.u <= 1 &&
              b.end.every(Number.isFinite)
            )
          )
            throw Error(item.id + JSON.stringify(b))
          maxRatio = Math.max(maxRatio, b.R / b.limit)
          branches++
        }
        samples.push({ width: hi - lo, height: maxY })
      }
      if (!(samples[0].height > samples[6].height)) throw Error('幼树高度 ' + item.id)
      if (!(samples[3].width < samples[0].width)) throw Error('密林冠幅 ' + item.id)
      // Same seed, fixed scale: move just the competitor. Check local wood rather than rotation.
      const centroid = (dx) => {
        const audit = []
        specimen(item.id, {}, 0, false, 0, { nearby: [{ dx, dz: 0, size: 1.22 }], audit })
        const tips = audit.filter((b) => b.style === 'twig')
        return tips.reduce((x, b) => x + b.end[0], 0) / tips.length
      }
      if (!(centroid(-2.7) > centroid(2.7))) throw Error('邻树响应 ' + item.id)
      cases.push([
        item.id,
        scenarios.length,
        branches,
        maxRatio.toFixed(2),
        samples[0].width.toFixed(2),
        samples[3].width.toFixed(2),
      ])
    }
    return cases
  }, process.argv.includes('--full'))
  console.log('树种、组合数、检查分枝数、最大子枝半径比、林缘和密林冠宽', growth)
  const audit = await page.evaluate(() => {
    const { specimens, specimen } = plants
    return specimens.map((item) => {
      const start = performance.now(),
        results = []
      for (const variant of [0, 1, 2, 0]) {
        const plant = specimen(item.id, {}, variant)
        let count = 0,
          hash = 0,
          low = Infinity,
          high = -Infinity
        plant.traverse((o) => {
          if (!o.geometry) return
          const g = o.geometry
          count += g.index.count / 3
          for (const a of Object.values(g.attributes))
            if (!a.array.every(Number.isFinite)) throw Error('NaN ' + item.id)
          if (!g.index.array.every((i) => i < g.attributes.position.count)) throw Error('Index ' + item.id)
          const { position } = g.attributes
          for (let i = 0; i < position.count; i++) {
            hash = (Math.imul(31, hash) + ((position.getX(i) * 1e6) | 0)) | 0
            low = Math.min(low, position.getY(i))
            high = Math.max(high, position.getY(i))
          }
        })
        if (!count || low > 0 || high <= 0) throw Error(item.id + ' 触地 ' + low)
        results.push({ count, hash, low, high })
      }
      return { name: item.name, results, ms: Math.round((performance.now() - start) / 4) }
    })
  })
  for (const { name, results, ms } of audit) {
    assert.deepEqual(results[0], results[3])
    assert.equal(new Set(results.map((t) => t.hash)).size, 3)
    console.log(name, results[0].count, results[0].high.toFixed(3), ms + 'ms')
  }
} finally {
  await browser.close()
}
