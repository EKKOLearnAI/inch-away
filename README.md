# 一寸远方 · Inch Away

驾驶小黄车，从林间树屋一路穿过山脊、雪林和奇幻森林，抵达珠光海岸。五段路共用一辆车，支持选段和四座传送门双向通行。

这个仓库用于独立重构。Vite 入口和单文件离线版共用同一套 Three.js 游戏代码。标签 `baseline-5` 保存引入 Vite 之前的版本，可用来核对驾驶、画面和声音。

## 启动开发版

使用 Node.js 24 和 npm，在仓库根目录执行以下命令。

```sh
npm ci --include=dev
npm run dev
```

打开终端显示的地址。按 **W / S** 前进和倒车，**A / D** 转向，**L** 打开选段菜单，**R** 恢复跟车视角。地址末尾添加 `#segment-05` 直达海岸，添加 `#portal-04` 从千灯古树门前试驾。

| 命令 | 用途 |
| --- | --- |
| `npm run build` | 检查 TypeScript 入口，生成可部署的网页目录 `dist/` |
| `npm run preview` | 在本机预览构建结果 |
| `npm run setup:offline` | 安装前两段锁文件指定的离线构建和浏览器测试依赖，首次使用离线工具前运行 |
| `npm run build:offline` | 从源码重建连续版单个 HTML |
| `npm test` | 重建并用本机 Chrome 检查离线连续驾驶、选段和传送门 |

直接离线试玩时，用支持 WebGL 2 的浏览器打开 `一寸远方/index.html`。仓库根目录的 HTML 是 Vite 模块入口，需要通过开发服务运行。

## 改造范围

- `src/main.ts` 负责网页端的贴图、缩略图和鸟鸣初始化。原版驾驶界面由 Vite 配置读取，游戏逻辑仍在 `一寸远方/` 下。
- 路线和画面的约定见[分段与接续规则](一寸远方/分段与接续规则.md)、[系列风格规范](一寸远方/系列风格规范.md)和[原版说明](一寸远方/README.md)。改动游戏逻辑后，分别验证网页与单文件离线入口。
- 将来接入 [Capacitor](https://capacitorjs.com/docs/getting-started) 时，可将 `webDir` 指向 `dist`。目前只包含网页和离线构建。移动端需实测雪地、浅滩、穿门、触屏安全区、切后台与音频恢复。
- 初始快照来自 [douyin-games 的一寸远方目录](https://github.com/EKKOLearnAI/douyin-games/tree/c2a304921b172470cd5a4e14ba01760a03c37217/一寸远方)。未纳入旧循环音轨和其他作品。原说明提及的[兴趣卡工程](https://github.com/EKKOLearnAI/douyin-games/tree/main/interest-cards/acorn-post)继续独立维护。
