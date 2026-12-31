// Each key names one factory in models/<id>.ts. Keep this module DOM-free
// so the build can validate the same registry that the game reads.
/** @satisfies {Record<string, {name: string, category: string, keywords?: string}>} */
export const registry = {
  traveler: { name: '背包小旅人', category: '人物', keywords: '小人 司机 下车 行走 旅行者 围巾' },
  'braided-traveler': { name: '麻花辫女孩', category: '人物', keywords: '小旅人 女生 双马尾 辫子 贝雷帽 司机' },
  'beetle-cabin': { name: '小黄车内饰', category: '车辆', keywords: '驾驶舱 车内 座椅 仪表盘 方向盘 甲壳虫' },
  'valley-oak': {
    name: '虬枝古木',
    category: '草木与菌类',
    keywords: '古树 树根 板根 树干 根颈 苔藓 奇幻森林 ancients.ts roots.ts',
  },
  'ancient-arch': {
    name: '古树拱门',
    category: '地标',
    keywords: '树拱门 树拱 古木 拱顶 板根 树根 苔藓 奇幻森林 ancients.ts',
  },
  'cottage-trunk': { name: '树屋主干', category: '草木与菌类', keywords: '树干 树皮 苔藓 cottage.ts' },
  'cottage-crown': {
    name: '树屋枝叶',
    category: '草木与菌类',
    keywords: '树冠 树枝 树叶 cottage.ts canopy.ts',
  },
  'cottage-roots': { name: '树屋板根', category: '草木与菌类', keywords: '树根 根系 树屋根部 cottage.ts' },
  'overlook-bench': { name: '观景长椅', category: '设施' },
  'ridge-post': { name: '山脊护桩', category: '设施' },
};
