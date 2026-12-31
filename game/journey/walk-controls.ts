import { canBoard, leaveCar, walk, type Walker } from './walking.ts';
import type { Ride } from '../shared/motion.ts';
import { companion, durations, type TravelerChoice } from './seating.ts';
import { cruiseCheck } from './cruise.ts';

function blockedHint(reason: string, touch: boolean) {
  if (reason === '小黄车') return touch ? '小黄车挡住了路，点「上车」' : '小黄车挡住了路，按 E 上车';
  if (reason === '传送门') return '要开车才能穿过传送门';
  if (reason === '深水区') return '前面水太深了，沿岸走吧';
  if (reason === '陡坡') return '坡太陡了，试试从旁边绕上去';
  if (reason === '陡坎') return '前面落差太大，绕路下去吧';
  if (reason === '路段终点') return '已经走到尽头了，往回走吧';
  if (reason.endsWith('边缘') || reason === '林间路肩') return '到了' + reason + '，往路中间走吧';
  return '前面是' + reason + '，试试绕过去';
}

export function walkControls(
  state: { ride: Ride; walker: Walker | null; driver: TravelerChoice; spin: number; zoom: number; lift: number; cockpit: boolean },
  route, queue, clearInput, hint,
) {
  const { ride } = state;
  const hud = document.querySelector<HTMLElement>('#hud');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer:coarse)');
  const actions = document.createElement('div');
  actions.id = 'travel-actions';
  const pilot = document.createElement('button');
  pilot.id = 'cruise';
  pilot.className = 'glass';
  pilot.setAttribute('aria-keyshortcuts', 'P');
  pilot.setAttribute('aria-label', '自动巡航');
  pilot.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 18a10 10 0 1 1 18 0M5 8l2 2m5-5v3m7 0-2 2M4 14h2m12 0h2"/>
    <circle cx="12" cy="15" r="2"/><path d="m13.5 13.5 3-3"/>
    </svg><span>巡航</span><kbd>P</kbd>`;
  let cruising = false;
  let dismissCruise: (() => void) | undefined;
  function setCruise(active: boolean) {
    cruising = active;
    pilot.setAttribute('aria-pressed', String(active));
    pilot.title = active ? '结束巡航 (P)' : '沿路自动巡航 (P)';
    dismissCruise?.();
    dismissCruise = undefined;
  }
  setCruise(false);
  const cruise = {
    get active() { return cruising; },
    cancel() { if (cruising) setCruise(false); },
    toggle() {
      if (route.menu.open || state.walker) return;
      if (cruising) {
        setCruise(false);
        hint('已退出巡航', 1300);
      } else {
        const issue = cruiseCheck(ride, route.lane);
        if (issue) return hint(issue, 2300);
        setCruise(true);
        dismissCruise = hint('自动巡航中 · 转向或踩踏板接管', 2600);
      }
      queue();
    },
  };
  pilot.onclick = cruise.toggle;
  const driverKey = 'inch-away.driver';
  try {
    if (localStorage.getItem(driverKey) === 'girl') state.driver = 'girl';
  } catch {}
  const swap = document.createElement('button');
  swap.id = 'switch-traveler';
  swap.className = 'glass';
  swap.setAttribute('aria-keyshortcuts', 'G');
  swap.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="8" cy="8" r="3.5"/><path d="M1.5 20v-1.2a6.5 5.2 0 0 1 13 0V20M15 5a3.5 3.5 0 0 1 0 6.7M17.5 14c3.1.6 5 2.1 5 5V20"/>
    </svg><span>换人</span><kbd>G</kbd>`;
  const camera = document.createElement('button');
  camera.id = 'car-view';
  camera.className = 'glass';
  camera.setAttribute('aria-keyshortcuts', 'V');
  camera.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>
    </svg><span></span><kbd>V</kbd>`;
  const hurry = document.createElement('button');
  hurry.className = 'glass';
  hurry.dataset.action = 'hurry';
  hurry.title = '按住小跑 (Shift)';
  hurry.setAttribute('aria-keyshortcuts', 'Shift');
  hurry.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 8h11a3 3 0 1 0-3-3M2 12h17a2 2 0 1 0-2-2M5 16h9a3 3 0 1 1-3 3"/>
    </svg><span>小跑</span><kbd>Shift</kbd><i role="meter" aria-label="体力" aria-valuemin="0" aria-valuemax="100"></i>`;
  const meter = hurry.querySelector('i');
  const effort = hurry.querySelector('span');
  const button = document.createElement('button');
  button.id = 'travel-mode';
  button.className = 'glass';
  button.setAttribute('aria-keyshortcuts', 'E');
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <g class="on-foot"><circle cx="14" cy="4" r="2"/><path d="m5 13 2-4 5-2 3 5 4 1M12 7l-2 7 5 3 1 5M10 14l-1 4-4 3"/></g>
    <g class="drive"><path d="m4 11 2-6h12l2 6M3 18h18v-6l-1-1H4l-1 1zM5 18v2m14-2v2M6 14h2m8 0h2"/></g>
    <path class="compass" d="M12 2 4 21l8-4 8 4z" fill="currentColor"/>
    </svg><span></span><kbd>E</kbd>`;
  const label = button.querySelector('span');
  const arrow = button.querySelector<SVGElement>('.compass');
  const stick = document.createElement('div');
  stick.id = 'walk-stick';
  stick.className = 'glass';
  stick.setAttribute('aria-label', '拖动摇杆行走');
  stick.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="m45 12 5-5 5 5M45 88l5 5 5-5M12 45l-5 5 5 5M88 45l5 5-5 5"/></svg><i></i>';
  actions.append(pilot, swap, camera, button, hurry);
  hud.append(actions, stick);
  const thumb = stick.querySelector('i');
  let pointer: number | null = null, horizontal = 0, vertical = 0;
  let dismissBlock: ((delay?: number) => void) | undefined;

  function releaseStick() {
    pointer = null;
    horizontal = vertical = 0;
    thumb.style.transform = '';
  }
  function drag(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    const rect = stick.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    const reach = rect.width * 0.31;
    const length = Math.hypot(x, y);
    const scale = length < 4 ? 0 : 1 / Math.max(reach, length);
    horizontal = x * scale;
    vertical = -y * scale;
    thumb.style.transform = 'translate(' + horizontal * reach + 'px,' + -vertical * reach + 'px)';
    queue();
  }
  stick.onpointerdown = (e) => {
    if (pointer != null) return;
    pointer = e.pointerId;
    stick.setPointerCapture(pointer);
    drag(e);
  };
  stick.onpointermove = drag;
  stick.onpointerup = stick.onpointercancel = stick.onlostpointercapture = (e) => {
    if (pointer === e.pointerId) releaseStick();
  };
  stick.oncontextmenu = (e) => e.preventDefault();

  function towardCar(p: Walker) {
    return Math.atan2(p.x - ride.x, p.z - ride.z) - ride.follow;
  }
  function update() {
    const p = state.walker;
    swap.disabled = button.disabled = !!p?.change;
    hud.classList.toggle('exchanging', p?.change?.kind === 'return' || p?.change?.kind === 'swap');
    if (p) {
      const percent = Math.round(p.stamina * 100);
      if (meter.getAttribute('aria-valuenow') !== String(percent)) {
        meter.setAttribute('aria-valuenow', String(percent));
        meter.style.transform = 'scaleX(' + p.stamina + ')';
      }
      hurry.classList.toggle('resting', p.tired);
      hurry.classList.toggle('brisk', p.haste > 0.1 && p.speed > 0 && !p.tired);
      const caption = p.tired ? '恢复' : '小跑';
      if (effort.textContent !== caption) effort.textContent = caption;
    } else {
      camera.querySelector('span').textContent = state.cockpit ? '车外' : '车内';
      camera.title = state.cockpit ? '切换到车外 (V)' : '切换到车内 (V)';
    }
    const mode = !p ? 'on-foot' : canBoard(ride, p) ? 'drive' : 'compass';
    if (button.dataset.mode !== mode) {
      button.dataset.mode = mode;
      label.textContent = !p ? '下车' : mode === 'drive' ? '上车' : '找车';
      button.title = (!p ? '副驾下车' : mode === 'drive' ? '回到副驾' : '找车') + ' (E)';
    }
    if (mode === 'compass') arrow.style.transform = 'rotate(' + (state.spin - towardCar(p)) + 'rad)';
  }
  function switchView() {
    if (route.menu.open || state.walker) return;
    state.cockpit = !state.cockpit;
    state.spin = state.lift = 0;
    state.zoom = 1;
    update();
    queue();
  }
  function travelerLabel() {
    swap.title = state.driver === 'girl' ? '女孩下车，小旅人接手驾驶 (G)' : '小旅人下车，女孩接手驾驶 (G)';
    swap.setAttribute('aria-label', '换人，' + swap.title);
  }
  function finishExchange() {
    state.driver = companion(state.driver);
    try {
      localStorage.setItem(driverKey, state.driver);
    } catch {}
    travelerLabel();
    hint(state.driver === 'girl' ? '女孩开车，小旅人下车' : '小旅人开车，女孩下车', 2100);
  }
  function clearBlock() {
    dismissBlock?.();
    dismissBlock = undefined;
    if (state.walker) state.walker.blocked = null;
  }
  function reset() {
    clearBlock();
    state.walker = null;
    state.cockpit = false;
    hud.classList.remove('walking');
    update();
  }
  function changeSeats(exchange: boolean) {
    if (route.menu.open || state.walker?.change) return;
    cruise.cancel();
    if (ride.speed) return hint(exchange ? '请先停车再换人' : '请先停车再下车');
    const p = state.walker;
    if (p && !canBoard(ride, p)) {
      state.spin = towardCar(p);
      state.lift = 0;
      state.zoom = 1;
      hint(exchange ? '已面向小黄车，走到车旁再换人' : '已面向小黄车，走近后可以上车');
    } else {
      // Reserve a safe landing before starting the return trip. If the
      // roadside is blocked neither occupant has to disappear or teleport.
      const next = exchange ? leaveCar(route, ride, 'driver') : p ?? leaveCar(route, ride);
      if (!next) return hint('这里没有落脚处，换个地方停车吧', 4200, 'obstacle');
      clearInput();
      ride.steer = 0;
      ride.blocked = null;
      ride.brake = false;
      state.cockpit = false;
      if (exchange) {
        if (p) {
          next.stamina = p.stamina;
          next.tired = p.tired;
        }
        if (reduced.matches) {
          state.walker = next;
          finishExchange();
        } else {
          state.walker = p ?? next;
          state.walker.change = p ? { kind: 'return', landing: next, progress: 0 } : { kind: 'swap', progress: 0 };
          hint('交接方向盘', 1200);
        }
      } else {
        state.walker = next;
        if (!reduced.matches) next.change = { kind: p ? 'board' : 'exit', progress: 0 };
        else if (p) reset();
        hint(p ? '已回到副驾' : touch.matches ? '摇杆行走 · 按住小跑' : 'WASD 行走 · 按住 Shift 小跑');
      }
      state.spin = state.lift = 0;
      state.zoom = 1;
      hud.classList.toggle('walking', !!state.walker);
    }
    update();
    queue();
  }
  const toggle = () => changeSeats(false);
  const switchTraveler = () => changeSeats(true);
  button.onclick = toggle;
  camera.onclick = switchView;
  swap.onclick = switchTraveler;
  travelerLabel();
  update();
  return {
    toggle, reset, switchView, switchTraveler, cruise,
    release() {
      cruise.cancel();
      releaseStick();
      clearBlock();
    },
    tick(dt: number, right: number, forward: number, brisk: boolean) {
      const p = state.walker;
      if (p.change) {
        const change = p.change;
        change.progress += dt / durations[change.kind];
        if (change.progress < 1) return true;
        p.change = null;
        if (change.kind === 'return') {
          state.walker = change.landing;
          state.walker.change = { kind: 'swap', progress: 0 };
          return true;
        }
        if (change.kind === 'board') {
          clearInput();
          reset();
          return true;
        }
        if (change.kind === 'swap') {
          clearInput();
          finishExchange();
          update();
          return true;
        }
      }
      const previous = p.blocked;
      walk(route, ride, p, dt, state.spin, right + horizontal, forward + vertical, brisk);
      if (p.blocked && p.blocked !== previous) {
        dismissBlock = hint(blockedHint(p.blocked, touch.matches), 0, 'obstacle');
      } else if (!p.blocked && dismissBlock) {
        if (p.speed) clearBlock();
        else if (previous) dismissBlock(1200);
      }
      update();
      return !!(right || forward || horizontal || vertical || p.stride || p.stamina < 1);
    },
  };
}
