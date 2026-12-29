import { conditions } from './growth.ts'
import { oak, willow, cherry, birch } from './broadleaf.ts'
import { pine, fir } from './conifers.ts'
import { plantKit } from './geometry.ts'
import { sedge, foxtail, fern, sorrel, daisies, bells } from './meadow.ts'
import { maple, mapleTwig } from './maple.ts'
import { mushrooms, rock } from './forest.ts'

// Footprint is only used by the presentation plinth. Plant origins are at the soil surface.
export const specimens = ([
  ['sedge', '林缘细草', sedge, 0.36, '外圈的老叶弯向地面，中心嫩叶直立。转到侧面看叶身中间的折脊。'],
  ['tail', '金穗狗尾草', foxtail, 0.43, '穗轴顶端微微低垂。每粒小穗旁伸出长短不同的芒毛，逆光时最清楚。'],
  ['fern', '卷芽山蕨', fern, 0.57, '看中间尚未展开的三个卷芽，再沿着叶轴看两侧错开的细齿。'],
  ['sorrel', '黄花酢浆草', sorrel, 0.48, '每片小叶沿中脉向上折起，三颗心形的叶尖围着细长叶柄。'],
  ['daisy', '林下雏菊', daisies, 0.49, '花盘上排着细小的金黄管状花。几支含苞的花茎藏在开放的花朵间。'],
  ['bell', '白铃兰', bells, 0.52, '沿着弓形花茎往上看，花朵逐渐变小。压低镜头能看见六瓣花沿和花蕊。'],
  ['cap', '红伞菇', mushrooms, 0.71, '三把伞从幼小到舒展。转到下方看长短相间的菌褶和起伏的菌环。'],
  ['stone', '孢蒴苔石', rock, 0.65, '绒苔贴着石头的起伏生长。细梗顶端的褐色小囊是孢蒴。'],
  ['twig', '枫树新枝', mapleTwig, 0.19, '沿着叶柄看掌状叶片的分裂。分叉的细脉、叶缘和卷折都能从侧面看到。'],
  ['maple', '秋日山枫', maple, 1.38, '树根向外伸展，主干随高度收细。绕过树冠能看到分层伸出的侧枝。'],
  ['oak', '林地老橡', oak, 2.06, '看板根怎样接进粗枝。放大树冠外侧，叶片有圆钝的裂片，叶下藏着橡子。'],
  ['willow', '溪畔垂柳', willow, 1.74, '主枝向外拱起，嫩枝从高处垂下，细长的柳叶顺着枝梢转向。'],
  [
    'cherry',
    '春山野樱',
    cherry,
    1.72,
    '花簇沿着短枝开放。凑近能看到五瓣花的缺刻、暖黄色的花心和未开的花苞。',
  ],
  ['birch', '金叶白桦', birch, 1.42, '树干有横向的深色皮孔。试试双干、三干和独干，看金叶之间透出的空隙。'],
  ['pine', '迎风山松', pine, 1.86, '主干迎风回弯，枝条横向伸展。转到下方看层叠的针叶和悬在枝下的松果。'],
  ['fir', '雪岭冷杉', fir, 1.51, '冷杉的枝层从下向上收窄。压低视角，看雪沿下面露出的蓝绿色针叶。'],
] as const).map(([id, name, make, radius, note], i) => ({
  id,
  name,
  make,
  radius,
  note,
  seed: 9043 + i * 139,
  tree: i >= 9,
}))
export function specimen(id, materials, variant = 0, detail = true, site = 0, options: import('./growth.ts').GrowthOptions = {}) {
  const item = specimens.find((p) => p.id === id)
  if (!item) throw Error('未知模型 ' + id)
  const seed = item.seed + variant * 33233 + Math.imul(site, 0x9e3779b1)
  const kit = Object.assign(plantKit(materials, seed, detail, options.road), {
    seed, variant, id,
    growth: item.tree ? conditions(id, site, options) : undefined,
    audit: options.audit,
  })
  item.make(kit)
  const model = kit.finish()
  model.name = item.name
  model.userData = {
    id,
    variant,
    detail,
    site,
    ...(item.tree ? { age: kit.growth.age, habitat: kit.growth.habitat } : {}),
  }
  return model
}
