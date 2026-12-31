import { clamp, TAU } from './lib.ts';

// Express vertical travel in screen heights. Keep a level band for
// circling the car, then use a longer, finer stroke for the sky. Mapping
// both ways lets another swipe continue from the last pitch without a jump.
const maxZoom = 1.72;
function travel(lift) {
  if (lift >= 0) return lift / 8;
  return lift >= -4 ? lift * 0.055 : -0.22 + (lift + 4) * 0.16;
}
function pitch(y) {
  if (y >= 0) return Math.min(5.25, y * 8);
  return y >= -0.22 ? y / 0.055 : Math.max(-5.25, -4 + (y + 0.22) / 0.16);
}

export function bindOrbit(el, state, pointers, queue) {
  // Store the pose at the start of each gesture. Crossing 0° never clamps or snaps the camera.
  let start;
  function begin() {
    const [a, b] = pointers.values();
    if (!a) return;
    start = {
      x: a.x,
      y: a.y,
      spin: state.spin,
      travel: travel(state.lift),
      zoom: state.zoom,
      gap: b ? Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)) : 0,
    };
  }
  el.onpointerdown = (e) => {
    if (document.body.classList.contains('immersive')) return;
    if (e.button !== 0 || pointers.size === 2) return;
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    begin();
  };
  el.onpointermove = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX;
    p.y = e.clientY;
    const [a, b] = pointers.values();
    if (b) {
      const gap = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      state.zoom = clamp((start.zoom * start.gap) / gap, 0.59, maxZoom);
    } else {
      const dx = a.x - start.x,
        dy = a.y - start.y;
      state.spin = start.spin - (dx * TAU) / innerWidth;
      state.lift = pitch(start.travel + dy / innerHeight);
    }
    queue();
  };
  document.addEventListener('pointerlockchange', () => pointers.clear());
  el.addEventListener('mousemove', (e: MouseEvent) => {
    if (document.pointerLockElement !== el) return;
    state.spin -= e.movementX * TAU / innerWidth;
    state.lift = pitch(travel(state.lift) + e.movementY / innerHeight);
    queue();
  });
  el.addEventListener('contextmenu', (e: MouseEvent) => {
    if (document.pointerLockElement === el) e.preventDefault();
  });
  el.onpointerup =
    el.onpointercancel =
    el.onlostpointercapture =
      (e) => {
        if (!pointers.delete(e.pointerId)) return;
        begin();
      };
  el.onwheel = (e) => {
    if (document.body.classList.contains('immersive') && document.pointerLockElement !== el) return;
    e.preventDefault();
    state.zoom = clamp(
      state.zoom * Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.033 : e.ctrlKey ? 0.009 : 0.001)),
      0.59,
      maxZoom,
    );
    queue();
  };
}
