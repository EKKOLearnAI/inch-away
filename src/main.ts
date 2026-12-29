import { createLifecycle } from './platform';
import '../一寸远方/journey/menu.css';
import './shell.css';
import birds from '../一寸远方/第二段路/src/birds.m4a?inline';

// 沿用原版资源名。网页端由 Vite 管理贴图地址，鸟鸣解码器接收 data URL。
const textures = import.meta.glob<string>('../一寸远方/第二段路/maps/*.{jpg,hdr}', {
  eager: true, query: '?url', import: 'default',
});
const thumbnails = import.meta.glob<string>('../一寸远方/journey/views/*.jpg', {
  eager: true, query: '?url', import: 'default',
});

function byName(files: Record<string, string>) {
  return Object.fromEntries(Object.entries(files).map(([path, url]) => {
    const name = path.split('/').pop()!.replace(/(?:_\dk)?\.(jpg|hdr)$/, '');
    return [name, url];
  }));
}

Object.assign(window, {
  inchAway: createLifecycle(),
  maps: byName(textures),
  gameAudio: { birds },
  __JOURNEY_VIEWS__: byName(thumbnails),
});

// 游戏启动时立即读取资源，必须在赋值之后再加载。
void import('../一寸远方/journey/main.js');
