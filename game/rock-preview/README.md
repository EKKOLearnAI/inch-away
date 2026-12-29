# 一寸远方 · 山石审样

用支持 WebGL 2 的浏览器离线打开本目录的 `index.html`，点左上角「选段」或按 L。菜单顶部的六个地点都可直接停车、拖动环视、缩放和继续驾驶。按 R 回到跟车视角。原有四段路和三座双向传送门继续可用。

| 地点 | 观察重点 |
| --- | --- |
| 桥边溪石 | 从桥侧看圆石、溪流分叉与水面 |
| 风机山脊 | 沿弯道看外侧坡面和远山，再回望风机与湖岸 |
| 雪口层岩 | 对比岩面断裂、雪盖边缘和背后的山口 |
| 红枫岩壁 | 向左转看岩层怎样伸入土坡，再沿公路下行 |
| 云瀑远山 | 看浮岛后方的山脊和水面倒影，在天气面板切换晴空、山雾 |
| 林下溪谷 | 低机位看长苔的溪石和水边小砾石 |

## 模型与取景

[山体](../shared/landforms.js)控制山脊、坡面、湖岸和远景雾色。[山石](../shared/stone.js)生成路边块石、溪石、碎砾和山口岩层，岩面使用已有的石材纹理。形状由种子、坡度和所在位置决定，模拟风化和断裂的外观。路面中心线、车辆和传送门沿用连续版。云瀑湾保留悬浮林岛和瀑布，第四段沿用现有苔岩的远近网格切换。连续版和分集都已接入[草木图鉴](../plant-library/index.html)的行车模型。

山石效果已进入正式场景。构建选项 `--landscape` 额外启用六个地点快捷入口，单独输出审样版。以下命令从本目录运行，使用第二段路的依赖、本机 Chrome 和 FFmpeg。

```sh
(cd ../segment-02 && node build.mjs --landscape)
node check.mjs
node render.mjs --route --before="/替换前连续版所在目录/index.html" --film
```

`check.mjs` 在桌面和触屏模拟中检查六处落点、网格与路肩岩块的埋入位置。`render.mjs` 使用 `--before` 指定原版连续入口，对两版按同一机位取景。原版可以从「替换前五个入口.zip」解压得到。指定 `--route` 比较正式版，输出到 `demo-media/inch-away/route-comparison`。省略 `--route` 时比较本目录的审样版，输出到 `demo-media/inch-away/rock-preview`。`--film` 另存无声行车录像。

全程驾驶、天气与性能检查使用第二段路的 `check-journey.mjs`、`check-weather.mjs` 和 `profile-journey.mjs --quick`。这些脚本默认读取上一级连续版。`node ../journey/check-scenery.mjs` 检查正式版沿线的草木、山石和接地情况。
