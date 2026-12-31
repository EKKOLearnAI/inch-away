// Controls and visible animation share a clock. Only distant, slow scenery
// can idle. Static, hidden and paused views don't request a render.
export const motionFps = 60;

export function sceneFps(active: boolean, animated: boolean) {
  return animated ? motionFps : active ? 30 : 0;
}

export function drivingFrames(tick: (dt: number, elapsed: number) => number, capture: boolean, paused: () => boolean = () => false) {
  let frame = 0,
    last = 0,
    next = 0,
    rate = 0,
    away = false;

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    rate = 0;
  }
  function queue() {
    if (__APP_SHELL__ && !window.inchAway.active) return;
    if (away || document.hidden || paused()) return;
    if (!frame) last = performance.now();
    if (!frame || rate < motionFps) next = last;
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function draw(time: number) {
    if (away || document.hidden || paused()) return stop();
    if (time + 1 >= next) {
      // Physics caps its step after a stall. The solar clock needs the full
      // foreground interval, including when only the sun is moving.
      const elapsed = Math.max(0, (time - last) / 1000);
      const dt = Math.max(0.001, Math.min(elapsed, 0.065));
      last = time;
      const fps = tick(dt, elapsed);
      if (!fps) return stop();
      const interval = 1000 / fps;
      // Carry fractional refresh time across callbacks (e.g. 144 Hz), but
      // never replay missed frames after a stall or a change of cadence.
      if (rate !== fps || time - next >= interval) next = time;
      rate = fps;
      next += interval;
    }
    frame = requestAnimationFrame(draw);
  }
  if (!capture) addEventListener('weatherchange', queue);
  addEventListener('blur', () => {
    away = true;
    stop();
  });
  addEventListener('focus', () => {
    away = false;
    if (!capture) queue();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (!capture) queue();
  });
  return { queue, stop };
}
