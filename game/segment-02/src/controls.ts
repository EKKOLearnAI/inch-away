import type { Walker } from '../../journey/walking.ts';
import { bindImmersive } from '../../journey/immersive.ts';
import type { TravelerChoice } from '../../journey/seating.ts';
import { destination } from '../../segment-03/src/route.ts';
import { drivingFrames, motionFps } from '../../shared/frames.ts';
import { audioSystem } from './sound.ts';
import { bindOrbit } from '../../shared/orbit-input.ts';
import { height } from './ground.ts';
import { startZ, exitZ, episode1Handoff, handoff, previewEndZ } from './route.ts';
import { drive, startRide, blockedBy } from './drive.ts';

export function controls(el, compose, capture, obstacles, route) {
  const surface = route?.height ?? height;
  const advance = route?.drive ?? drive;
  const nearby = route?.nearby ?? (() => obstacles);
  const $ = (sel) => document.querySelector(sel);
  const notice = $('#notice'),
    next = $('#next'),
    wheel = $('#steer');
  const ep1Key = 'acorn-post.episode1.exit';
  const ep2Key = 'acorn-post.episode2.exit';
  const itinerary = route?.itinerary;
  const menu = route?.menu;
  // The standalone mountain page keeps its original preview button.
  const stationPreview = !route?.third && (!itinerary || itinerary.last.previewEndZ === previewEndZ);
  let preview = stationPreview && location.hash === '#next';

  function atStation({ x, z, yaw }) {
    return (
      Number.isFinite(x) &&
      Number.isFinite(z) &&
      Number.isFinite(yaw) &&
      z <= -855 &&
      z >= exitZ &&
      !blockedBy(x, z, yaw, obstacles, previewEndZ)
    );
  }

  function loadStartPose() {
    const approach = menu?.lookouts?.get(location.hash) ?? itinerary?.portals.get(location.hash);
    if (approach) return approach;
    if (location.hash === '#station') return { ...handoff, z: -850 };
    if (location.hash === '#next') {
      try {
        const saved = JSON.parse(localStorage.getItem(ep2Key));
        if (saved && atStation(saved)) {
          // The old station car park reached past the new gate.
          const gate = itinerary?.byHash.get('#segment-02')?.exitS;
          if (gate != null && -saved.z > gate - 1.65) return itinerary.portals.get('#portal-02');
          return saved;
        }
      } catch {}
      return handoff;
    }
    if (route?.third) return handoff;
    if (itinerary && location.hash !== '#post')
      return (itinerary.byHash.get(location.hash) ?? route.departure ?? itinerary.list[0]).start;
    try {
      const prev = JSON.parse(localStorage.getItem(ep1Key));
      if (
        prev &&
        Number.isFinite(prev.x) &&
        Math.abs(prev.x - episode1Handoff.x) < 3.6 &&
        Number.isFinite(prev.yaw) &&
        prev.z === startZ &&
        !blockedBy(prev.x, startZ, prev.yaw, obstacles)
      )
        return prev;
    } catch {}
    return episode1Handoff;
  }

  function departure(pose) {
    const initial = startRide(pose, preview || route?.third);
    if (itinerary && !preview) initial.limit = itinerary.last.exitZ;
    initial.elevation = surface(initial.x, initial.z);
    return initial;
  }
  const ride = departure(loadStartPose());
  const sound = audioSystem(ride);
  const state = { spin: 0, lift: 0, zoom: 1, ride, walker: null as Walker | null, cockpit: false,
    driver: 'original' as TravelerChoice };
  const keys = new Set(),
    presses = new Map(),
    pointers = new Map();
  let tipTimer;
  const { queue, stop } = drivingFrames(tick, capture, () => menu?.open, () => !!cruise?.active);
  const walking = route?.walkControls?.(state, route, queue, clearInput, hint);
  const cruise = walking?.cruise;
  if (walking) bindImmersive(el, hint);

  function hint(text, duration = 4200, kind?: 'obstacle') {
    if (!kind && document.body.classList.contains('immersive')) return () => {};
    clearTimeout(tipTimer);
    notice.toggleAttribute('data-obstacle', kind === 'obstacle');
    notice.textContent = text;
    notice.style.opacity = 1;
    const hide = () => (notice.style.opacity = 0);
    if (duration) tipTimer = setTimeout(hide, duration);
    return (delay = 0) => {
      if (notice.textContent !== text) return;
      clearTimeout(tipTimer);
      if (delay) tipTimer = setTimeout(hide, delay);
      else hide();
    };
  }
  function clearInput() {
    walking?.release();
    if (state.walker) {
      state.walker.speed = state.walker.stride = state.walker.haste = state.walker.run = 0;
      state.walker.step = null;
    }
    clearHeldControls();
  }
  function clearHeldControls() {
    keys.clear();
    pointers.clear();
    presses.clear();
    document.querySelectorAll('.held').forEach((b) => b.classList.remove('held'));
  }
  function centerWheel() {
    cruise?.cancel();
    ride.steer = 0;
    queue();
  }
  wheel.onclick = centerWheel;
  function indicate(r) {
    wheel.querySelector('svg').style.transform = 'rotate(' + -r.steer * 238 + 'deg)';
    const deg = Math.round((Math.abs(r.steer) * 180) / Math.PI);
    wheel.querySelector('span').textContent = (deg ? (r.steer > 0 ? '左' : '右') : '') + deg + '°';
  }
  function reset() {
    Object.assign(state, { spin: 0, lift: 0, zoom: 1 });
    compose(state);
  }
  const held = (action, ...codes) => [...presses.values()].includes(action) || codes.some((c) => keys.has(c));

  function saveArrival(r) {
    try {
      localStorage.setItem(ep2Key, JSON.stringify({ x: r.x, z: r.z, yaw: r.yaw }));
    } catch {}
  }
  let savedPose;

  if (menu) {
    function pause() {
      stop();
      clearInput();
      ride.speed = 0;
      sound(false, state.walker);
    }
    function select(pose, usePreview = false) {
      clearTimeout(tipTimer);
      notice.style.opacity = 0;
      next.hidden = true;
      savedPose = undefined;
      preview = usePreview;
      walking?.reset();
      // The audio graph and the renderer follow the original vehicle.
      Object.assign(ride, departure(pose));
      route.resetSurface();
      indicate(ride);
      sound(false);
      reset();
    }
    menu.bind({ pause, resume: queue, select });
    addEventListener('hashchange', () => {
      const hash = location.hash;
      if (
        !menu.lookouts?.has(hash) &&
        !itinerary.byHash.has(hash) &&
        !itinerary.portals.has(hash) &&
        !['', '#post', '#station', '#next'].includes(hash)
      )
        return;
      pause();
      select(loadStartPose(), stationPreview && hash === '#next');
      if (menu.open) menu.toggle();
      else queue();
    });
  }

  function tick(dt, elapsed) {
    const r = state.ride;
    const gas = held('gas', 'KeyW', 'ArrowUp'),
      reverse = held('reverse', 'KeyS', 'ArrowDown');
    const turn = Number(held('left', 'KeyA', 'ArrowLeft')) - Number(held('right', 'KeyD', 'ArrowRight'));
    const brake = keys.has('Space');
    if (state.walker) {
      const moving = walking.tick(dt, brake ? 0 : -turn, brake ? 0 : Number(gas) - Number(reverse),
        held('hurry', 'ShiftLeft', 'ShiftRight'));
      const rate = compose(state, dt, elapsed);
      sound(false, state.walker);
      return moving || pointers.size ? motionFps : rate;
    }
    const wasBlocked = r.blocked;
    const previousZ = r.z;
    if (cruise?.active && (turn || brake || reverse)) cruise.cancel();
    const input = cruise?.active ? route.cruiseInput(r, route.lane) : { gas, reverse, turn, brake };
    const hit = advance(r, dt, input, nearby(r.z));
    if (cruise?.active && r.blocked) {
      cruise.cancel();
      hint('巡航已停止 · 前方是' + r.blocked, 4200, 'obstacle');
    } else if (cruise?.active && input.brake && !r.speed) {
      cruise.cancel();
      hint('抵达' + itinerary.last.to + ' · 巡航结束');
    } else if (hit) {
      if (r.blocked === '路段终点' && r.z < r.limit + 0.001) {
        hint(
          !stationPreview
            ? '抵达' + (itinerary?.last.to ?? destination) + ' · 拖动画面向四周看'
            : preview
              ? '已抵达' + destination
              : '沿山脊向右上坡 · 点击前往风雪垭口',
        );
      } else hint('遇到' + r.blocked + (reverse ? '，向前驶离' : '，请倒车驶离'), 4200, 'obstacle');
    }
    if (route && previousZ > startZ && r.z <= startZ && Math.abs(r.x - episode1Handoff.x) < 3.6) {
      try {
        localStorage.setItem(ep1Key, JSON.stringify({ x: r.x, z: startZ, yaw: r.yaw }));
      } catch {}
    }
    if (stationPreview && !preview && atStation(r)) {
      if (next.hidden) hint('抵达云脊气象小站 · 右侧可停车');
      next.hidden = false;
      if (!r.speed && (savedPose?.x !== r.x || savedPose?.z !== r.z || savedPose?.yaw !== r.yaw)) {
        saveArrival(r);
        savedPose = { x: r.x, z: r.z, yaw: r.yaw };
      }
    } else next.hidden = true;
    if (!r.blocked && (turn || (wasBlocked && (gas || reverse)))) notice.style.opacity = 0;
    indicate(r);
    sound(!input.brake && !r.blocked && input.gas !== input.reverse);
    const level = surface(r.x, r.z);
    r.elevation += (level - r.elevation) * (1 - Math.exp(-dt * 5.2));
    if (Math.abs(r.elevation - level) < 0.0004) r.elevation = level;
    const running =
      cruise?.active || (!r.blocked && (gas || reverse)) ||
      turn ||
      r.steer ||
      r.speed ||
      r.yaw !== r.follow ||
      level !== r.elevation;
    const rate = compose(state, dt, elapsed);
    return running || pointers.size ? motionFps : rate;
  }

  next.onclick = () => {
    clearInput();
    saveArrival(ride);
    preview = true;
    ride.limit = previewEndZ;
    ride.blocked = null;
    ride.brake = false;
    next.hidden = true;
    hint('第三程 · 向右爬升，越过风雪垭口');
    compose(state);
  };

  for (const b of document.querySelectorAll<HTMLElement>('[data-action]')) {
    b.onpointerdown = (e) => {
      e.preventDefault();
      cruise?.cancel();
      b.setPointerCapture(e.pointerId);
      presses.set(e.pointerId, b.dataset.action);
      b.classList.add('held');
      queue();
    };
    b.onpointerup =
      b.onpointercancel =
      b.onlostpointercapture =
        (e) => {
          if (!presses.delete(e.pointerId)) return;
          if (!held(b.dataset.action)) b.classList.remove('held');
          queue();
        };
    b.oncontextmenu = (e) => e.preventDefault();
  }

  bindOrbit(el, state, pointers, queue);
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const code = e.code;
    if (code === 'KeyL' && menu && !e.repeat) return menu.toggle();
    if (menu?.open) return;
    if (code === 'Space' || code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    if (code === 'KeyP' && cruise) return cruise.toggle();
    if (code === 'KeyE' && walking) return walking.toggle();
    if (code === 'KeyV' && walking) return walking.switchView();
    if (code === 'KeyG' && walking) return walking.switchTraveler();
    if (code === 'KeyC') return centerWheel();
    if (code === 'KeyR') return reset();
    if (
      !['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight'].includes(
        code,
      )
    )
      return;
    if (!code.startsWith('Shift')) cruise?.cancel();
    keys.add(code);
    queue();
  });
  addEventListener('keyup', (e) => {
    if (keys.delete(e.code)) queue();
  });
  function releaseFocus() {
    // A second window can take focus while the road is still visible.
    // Drop stale keys and gestures without cancelling automatic steering.
    if (cruise?.active) return clearHeldControls();
    clearInput();
    ride.speed = 0;
    ride.steer = 0;
    indicate(ride);
    sound(false, state.walker);
  }
  if (__APP_SHELL__) {
    window.inchAway.onActivity((active) => {
      if (active) {
        if (!capture) queue();
      } else {
        stop();
        releaseFocus();
      }
    });
  }
  addEventListener('blur', releaseFocus);
  $('#hud').hidden = capture;
  indicate(ride);
  if (!capture) queue();
  return state;
}
