import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { specimen, specimens } from './plants.ts'
import { palette, pod, carForDisplay, contact, landscape, copse } from './display.ts'
import { habitats, ages } from './growth.ts'
import { V } from './geometry.ts'

const $ = (s) => document.querySelector(s),
  stage = $('#view')
const all = [
  { id: 'grove', tree: false, radius: undefined, name: '枫下小径', note: '小黄车沿用游戏中的尺寸。转到车轮高度，看路旁的蕨叶、菌伞和野花。' },
  ...specimens,
]
const storage = 'inch-herbarium.v1'
let chosen = {},
  records = {}
const stock = { habitat: 'edge', age: 'mature' }
function clean(o) {
  return {
    habitat: Object.hasOwn(habitats, o?.habitat) ? o.habitat : stock.habitat,
    age: Object.hasOwn(ages, o?.age) ? o.age : stock.age,
  }
}
function desc(o) {
  return habitats[o.habitat] + ' · ' + ages[o.age]
}
try {
  chosen = JSON.parse(localStorage.getItem(storage) || '{}') || {}
  records = JSON.parse(localStorage.getItem(storage + '.growth') || '{}') || {}
} catch {}
function pushed(item, on) {
  item.setAttribute('aria-pressed', String(!!on))
}
function select(row, index) {
  ;[...$(row).children].forEach((el, i) => pushed(el, i === index))
}
async function init() {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100)
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  const canvas = renderer.domElement
  renderer.setClearColor(0, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.95
  const phone = matchMedia('(pointer:coarse)').matches
  const { mats, maps } = await palette(scene)
  stage.prepend(canvas)
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '拖动旋转，双指缩放，双击聚焦。方向键旋转，空格切换自转。')
  const orbit = new OrbitControls(camera, canvas)
  orbit.maxPolarAngle = Math.PI - 0.03
  orbit.zoomToCursor = true
  orbit.zoomSpeed = 1.4
  orbit.minZoom = 0.3
  orbit.maxZoom = 12
  orbit.autoRotateSpeed = 1.42
  const sun = new T.DirectionalLight(),
    sky = new T.HemisphereLight(),
    rim = new T.DirectionalLight()
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(phone ? 1536 : 2048)
  sun.shadow.bias = -0.00017
  scene.add(sun, sun.target, sky, rim)
  const car = carForDisplay(scene, maps),
    { ground, ao } = contact(scene)
  car.visible = false
  const white = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    color: 0xe4dccb,
    roughness: 0.68,
    envMapIntensity: 0.26,
  })
  const wire = new T.MeshBasicMaterial({ color: 0x245339, wireframe: true })
  const subject = new T.Group()
  scene.add(subject)
  let model,
    land,
    slot = -1,
    variant = 0,
    mode = 0,
    light = 0,
    soil = true,
    showCar = false,
    stand = false,
    bare = false,
    radius = 1
  let actualSize = V(),
    mid = V(),
    lastFrame = 0,
    loop = 0,
    timeout = 0
  let settings = stock
  for (const [key, values] of [
    ['habitat', habitats],
    ['age', ages],
  ] as const) {
    const menu = $('#' + key)
    for (const [id, label] of Object.entries(values)) menu.add(new Option(label, id))
    menu.onchange = () => open(slot, variant, stand, { ...settings, [key]: menu.value })
  }
  const nav = $('nav')
  const dispose = (group) => {
    if (!group) return
    group.removeFromParent()
    const shapes = new Set<T.BufferGeometry>()
    group.traverse((o) => {
      if (o.geometry) shapes.add(o.geometry)
    })
    for (const g of shapes) g.dispose()
  }
  const banks = all.map((item, i) => {
    const b = document.createElement('button')
    const thumb = document.createElement('img')
    thumb.alt = ''
    if (window.thumbnails[i]) thumb.src = window.thumbnails[i]
    b.append(thumb, item.name)
    b.onclick = () =>
      open(i, chosen[item.id] ?? 0, stand, item.tree && records[item.id] ? clean(records[item.id]) : settings)
    nav.appendChild(b)
    return b
  })
  const last = [0, all.findIndex((item) => item.id === 'oak')]
  ;[...$('#section').children].forEach((tab, i) => (tab.onclick = () => banks[last[i]].click()))
  function render() {
    renderer.render(scene, camera)
  }
  function spin(ms) {
    if (!orbit.autoRotate) return
    if (ms - lastFrame >= 1000 / 36) {
      orbit.update(Math.min(0.08, (ms - lastFrame) / 1000))
      lastFrame = ms
    }
    loop = requestAnimationFrame(spin)
  }
  function turn(value) {
    orbit.autoRotate = value
    pushed($('#orbit'), value)
    cancelAnimationFrame(loop)
    if (value) {
      lastFrame = performance.now()
      loop = requestAnimationFrame(spin)
    }
  }
  function resize() {
    const w = stage.clientWidth,
      h = stage.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(
      Math.min(2.5, Math.max(1.35, devicePixelRatio), (phone ? 1580 : 2450) / Math.max(w, h)),
    )
    renderer.setSize(w, h, false)
    const a = w / h
    const half = Math.max(
      actualSize.y * (h < 390 ? 0.72 : 0.6),
      (actualSize.x * (phone ? 0.585 : 0.61)) / a,
      0.05,
    )
    camera.left = -half * a
    camera.right = half * a
    camera.top = half
    camera.bottom = -half
    camera.updateProjectionMatrix()
    render()
  }
  function frame() {
    turn(false)
    pushed($('#trunk'), false)
    $('#trunk').textContent = '近看树干'
    const dir = stand
      ? V(0.115, 0.24, 1)
      : slot === 0
        ? V(0.28, 0.405, 1)
        : car.visible
          ? V(0.23, 0.34, 1)
          : V(
              0.42,
              slot === 7 ? 0.165 : all[slot].tree ? 0.18 : slot === 4 ? 0.72 : slot === 5 ? 0.52 : 0.36,
              1,
            )
    camera.position.copy(mid).addScaledVector(dir.normalize(), 18)
    camera.zoom = 1
    orbit.target.copy(mid)
    camera.lookAt(mid)
    camera.updateMatrixWorld()
    const bounds = new T.Box3(),
      p = V(),
      matrix = new T.Matrix4()
    const measure = (o) => {
      if (!o.geometry || o.material.transparent) return
      matrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld)
      const { position } = o.geometry.attributes
      for (let i = 0; i < position.count; i += 2) {
        bounds.expandByPoint(p.fromBufferAttribute(position, i).applyMatrix4(matrix))
      }
    }
    subject.traverseVisible(measure)
    if (car.visible) car.traverseVisible(measure)
    bounds.getSize(actualSize)
    camera.position.add(bounds.getCenter(p).setZ(0).applyQuaternion(camera.quaternion))
    orbit.target.copy(camera.position).addScaledVector(dir, -18)
    orbit.update()
    resize()
  }
  function lightUp() {
    const l = ([
      [0xffe8c6, 2.72, V(-5, 8, 4), 0xd5ecff, 1.12, 0xffedb9, 1.5],
      [0xf1f8ff, 1.25, V(4, 8, 3), 0xe5f1ff, 2.04, 0xe6faff, 0.55],
      [0xffb25c, 3.9, V(5, 4, -3), 0xc6d5ff, 0.97, 0xffdfae, 1.11],
    ] as const)[light]
    sun.color.set(l[0])
    sun.intensity = l[1]
    sun.position.copy(mid).addScaledVector(l[2].normalize(), 14)
    sun.target.position.copy(mid)
    sky.color.set(l[3])
    sky.groundColor.set(0xc2ac91)
    sky.intensity = l[4]
    rim.color.set(l[5])
    rim.position.set(-2, 1.2, -4)
    rim.intensity = l[6]
    const box = radius * 1.35
    const sc = sun.shadow.camera
    Object.assign(sc, { left: -box, right: box, bottom: -box, top: box, near: 0.25, far: 35 })
    sc.updateProjectionMatrix()
    sun.shadow.normalBias = box * 0.0014
    renderer.shadowMap.needsUpdate = true
    document.body.dataset.light = String(light)
    $('#lightText').textContent = $('select').options[light].textContent
    if (car.visible) {
      scene.userData.lightVersion = (scene.userData.lightVersion || 0) + 1
      const visible = ground.visible
      ground.visible = false
      car.reflect(renderer, 0)
      ground.visible = visible
    }
  }
  function layout() {
    const saved = all[slot]
    const R = saved.radius ?? 3.42
    car.visible = showCar
    land.visible = soil
    if (showCar) {
      if (stand) car.park(-0.61, 1.35, 2.18, () => 0)
      else if (slot) car.park(Math.max(R + 1.97, 2.52), 0, 2.24, () => 0)
      if (slot === 0) car.park(0.01, 0.37, 2.08, () => 0)
    }
    scene.updateMatrixWorld()
    const bb = new T.Box3().setFromObject(model, true)
    if (soil) bb.expandByObject(land, true)
    if (showCar) bb.expandByObject(car, true)
    mid = bb.getCenter(V())
    radius = bb.getSize(V()).length() * 0.5
    ground.position.y = stand && soil ? -0.815 : soil ? -(slot === 0 ? 0.39 : 0.25 * R) - 0.005 : -0.026
    ground.visible = soil || car.visible
    ao.visible = soil
    if (stand) ao.scale.set(9.86, 1, 5.61)
    else ao.scale.setScalar(slot === 0 ? 3.46 : R)
    ao.position.y = ground.position.y + 0.002
    pushed($('#auto'), showCar)
    pushed($('#soil'), soil)
    lightUp()
    frame()
  }
  function finish(n, draw = true) {
    mode = n
    document.body.dataset.mode = n
    model.traverse((o) => {
      if (!o.isMesh) return
      if (!o.userData.finish) o.userData.finish = o.material.name
      o.material = [mats[o.userData.finish], white, wire][n]
      o.castShadow = n !== 2 && o.userData.finish !== 'dew'
    })
    select('#finish', mode)
    renderer.shadowMap.needsUpdate = true
    if (draw) render()
  }
  function selection() {
    return all
      .filter(({ id }) => [0, 1, 2].includes(chosen[id]))
      .map(
        ({ id, name, tree }) =>
          name +
          ' ' +
          'ABC'[chosen[id]] +
          (id === 'grove' ? ' 景' : ' 版') +
          (tree ? '（' + desc(clean(records[id])) + '）' : ''),
      )
  }
  function notice(msg) {
    $('#notice').hidden = false
    $('#notice').textContent = msg
    clearTimeout(timeout)
    timeout = setTimeout(() => ($('#notice').hidden = true), 2700)
  }
  $('#copy').onclick = async () => {
    const list = selection().join('、')
    try {
      await navigator.clipboard.writeText(list)
      notice('已复制，可粘贴到对话里')
    } catch {
      const field = $('textarea')
      field.value = list
      $('dialog').showModal()
      field.focus()
      field.select()
    }
  }
  function review() {
    const count = selection().length
    $('#copy').hidden = !count
    $('#copy').textContent = '复制清单 (' + count + ')'
    const chosenHere =
      chosen[all[slot].id] === variant &&
      (!all[slot].tree || desc(settings) === desc(clean(records[all[slot].id])))
    $('#pick').textContent = chosenHere ? '已选这版' : '选这版'
    pushed($('#pick'), chosenHere)
    banks.forEach((b, i) => b.toggleAttribute('data-saved', chosen[all[i].id] != null))
    const keys = slot === 0 ? ['A 景', 'B 景', 'C 景'] : ['A 版', 'B 版', 'C 版']
    ;[...$('#versions').children].forEach((b, i) => (b.textContent = keys[i]))
    select('#versions', variant)
  }
  function foliage() {
    pushed($('#bare'), bare)
    model.traverse((o) => {
      if (o.isMesh && ['leaf', 'needle', 'petal', 'fruit', 'snow'].includes(o.name)) o.visible = !bare
    })
    renderer.shadowMap.needsUpdate = true
  }
  $('#bare').onclick = () => {
    bare = !bare
    foliage()
    if (car.visible) lightUp()
    render()
  }
  $('#stand').onclick = () => {
    if (!stand) open(slot, variant, true)
  }
  $('#single').onclick = () => {
    if (stand) open(slot, variant, false)
  }
  function open(i, v = 0, together = stand, growth = settings) {
    const changing = i !== slot
    const entry = all[i]
    const tree = !!entry.tree
    const group = Number(tree)
    last[group] = i
    select('#section', group)
    document.body.toggleAttribute('data-tree', tree)
    $('#trees').hidden = !tree
    const multi = tree && together
    $('#growth').hidden = !tree
    const site = clean(growth)
    const needSoil = tree && site.habitat !== settings.habitat
    if (tree) {
      settings = site
      $('#habitat').value = settings.habitat
      $('#age').value = settings.age
    }
    if (changing || multi !== stand || needSoil) {
      if (!tree || !all[slot]?.tree) {
        bare = false
        mode = 0
        soil = true
      }
      if (multi !== stand || !all[slot]?.tree || !tree) showCar = multi || i === 0
      stand = multi
      dispose(land)
      land = pod(
        mats,
        stand ? 10 : (entry.radius ?? 3.42),
        !i || stand,
        entry.id === 'fir',
        tree ? settings.habitat : 'edge',
      )
      if (stand) land.scale.set(1, 0.72, 0.57)
      subject.add(land)
    }
    pushed($('#single'), !stand)
    pushed($('#stand'), stand)
    slot = i
    variant = Number.isInteger(v) && v >= 0 && v < 3 ? v : 0
    dispose(model)
    model = stand
      ? copse(mats, entry.id, variant, settings)
      : i
        ? specimen(entry.id, mats, variant, true, 0, settings)
        : landscape(mats, variant)
    subject.add(model)
    if (tree) foliage()
    $('h2').textContent = entry.name
    $('footer p').textContent = stand
      ? '五棵同版树共享风向和光照。观察靠近邻树的一侧，再对比朝向空地的枝条。'
      : entry.note
    banks.forEach((b, j) => {
      b.hidden = !!all[j].tree !== tree
      if (i === j) b.setAttribute('aria-current', 'true')
      else b.removeAttribute('aria-current')
    })
    banks[i].scrollIntoView({ block: 'nearest', inline: 'nearest' })
    review()
    document.body.dataset.mode = String(mode)
    document.body.dataset.model = entry.id
    finish(mode, false)
    layout()
    try {
      history.replaceState(
        null,
        '',
        '#' +
          entry.id +
          '-' +
          (variant + 1) +
          (stand ? '-stand' : '') +
          (tree ? '-' + settings.habitat + '-' + settings.age : ''),
      )
    } catch {}
  }
  function jump() {
    const [name, n, ...parts] = location.hash.slice(1).split('-')
    const view = parts[0] === 'stand' ? parts.shift() : ''
    const idx = Math.max(
      0,
      all.findIndex((e) => e.id === name),
    )
    open(
      idx,
      n ? Number(n) - 1 : (chosen[all[idx].id] ?? 0),
      view === 'stand',
      parts.length ? { habitat: parts[0], age: parts[1] } : clean(records[name]),
    )
  }
  $('#pick').onclick = () => {
    const name = all[slot].id
    if ($('#pick').getAttribute('aria-pressed') === 'true') {
      delete chosen[name]
      delete records[name]
    } else {
      chosen[name] = variant
      if (all[slot].tree) records[name] = { ...settings }
    }
    let msg = chosen[name] == null ? '已取消选择' : '已记在本机，选好后可复制清单'
    try {
      localStorage.setItem(storage, JSON.stringify(chosen))
      localStorage.setItem(storage + '.growth', JSON.stringify(records))
    } catch {
      msg = '仅在本次打开期间保留'
    }
    review()
    notice(msg)
  }
  ;[...$('#finish').children].forEach((b, i) => (b.onclick = () => finish(i)))
  ;[...$('#versions').children].forEach((b, i) => (b.onclick = () => open(slot, i)))
  $('select').onchange = (e) => {
    light = e.target.selectedIndex
    lightUp()
    render()
  }
  $('#soil').onclick = () => {
    soil = !soil
    layout()
  }
  $('#auto').onclick = () => {
    showCar = !showCar
    layout()
  }
  $('#orbit').onclick = () => turn(!orbit.autoRotate)
  $('#home').onclick = frame
  $('#trunk').onclick = () => {
    if ($('#trunk').getAttribute('aria-pressed') === 'true') {
      frame()
      return
    }
    turn(false)
    const tree = stand ? model.children.find((o) => o.userData.site === 0) : model
    const P = tree.position.clone().add(V(0, settings.age === 'young' ? 0.39 : 0.72, 0))
    orbit.target.copy(P)
    camera.position.copy(P).addScaledVector(V(0.52, 0.245, 1).normalize(), 18)
    camera.zoom = Math.min(
      12,
      Math.min(camera.top / 1.21, camera.right / 1.32) * (settings.age === 'young' ? 1.39 : 1),
    )
    camera.updateProjectionMatrix()
    orbit.update()
    render()
    pushed($('#trunk'), true)
    $('#trunk').textContent = '返回全景'
  }
  function zoom(t) {
    camera.zoom = T.MathUtils.clamp(camera.zoom * t, 0.3, 12)
    camera.updateProjectionMatrix()
    render()
  }
  $('#plus').onclick = () => zoom(1.35)
  $('#minus').onclick = () => zoom(1 / 1.35)
  canvas.ondblclick = (e) => {
    const b = canvas.getBoundingClientRect()
    const p = V(
      (2 * (e.clientX - b.left)) / b.width - 1,
      1 - (2 * (e.clientY - b.top)) / b.height,
      0,
    ).unproject(camera)
    const delta = p.sub(orbit.target),
      n = camera.getWorldDirection(V())
    delta.addScaledVector(n, -delta.dot(n))
    camera.position.add(delta)
    orbit.target.add(delta)
    zoom(1.85)
  }
  canvas.onkeydown = (e) => {
    if (e.code === 'Space') turn(!orbit.autoRotate)
    else if (e.key === '+' || e.key === '=') zoom(1.2)
    else if (e.key === '-') zoom(1 / 1.2)
    else if (e.key === 'Home') frame()
    else if (e.key.startsWith('Arrow')) {
      const v = new T.Spherical().setFromVector3(camera.position.clone().sub(orbit.target))
      v.theta += (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0) * 0.15
      v.phi += (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0) * 0.12
      v.makeSafe()
      camera.position.copy(orbit.target).add(V().setFromSpherical(v))
      orbit.update()
    } else return
    e.preventDefault()
  }
  orbit.addEventListener('change', render)
  orbit.addEventListener('start', () => turn(false))
  jump()
  addEventListener('hashchange', jump)
  new ResizeObserver(resize).observe(stage)
  $('#busy').hidden = true
  if (location.search.includes('test')) {
    window.exhibit = {
      all,
      open,
      frame,
      render,
      scene,
      renderer,
      camera,
      orbit,
      get model() {
        return model
      },
      get land() {
        return land
      },
    }
  }
  window.ready = true
}
init().catch((e) => {
  console.error(e)
  $('#busy').textContent = '未能载入模型，请用支持 WebGL 2 的浏览器打开完整的离线文件。'
})
