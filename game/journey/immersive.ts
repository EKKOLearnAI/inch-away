// The HUD stays hidden during a temporary unlock. Crossing into a different
// window is a separate case: only an explicit click should take the mouse back.
export function bindImmersive(canvas: HTMLCanvasElement, hint: (text: string) => void) {
  const tools = document.getElementById('journey-tools');
  if (!tools) return;
  const button = document.createElement('button');
  button.id = 'immersive-toggle';
  button.className = 'glass';
  button.title = '沉浸模式 (I) · 按住 Alt 释放鼠标 · Esc 退出';
  button.setAttribute('aria-label', '沉浸模式');
  button.setAttribute('aria-keyshortcuts', 'I');
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4"/><circle cx="12" cy="12" r="3.5"/>
    </svg><span>沉浸</span>`;
  if (typeof canvas.requestPointerLock === 'function') tools.append(button);

  let mode: 'off' | 'entering' | 'locked' | 'free' | 'returning' = 'off';
  let alt = false;
  const ownsMouse = () => document.pointerLockElement === canvas;
  function exit() {
    mode = 'off';
    alt = false;
    document.body.classList.remove('immersive');
    if (ownsMouse()) document.exitPointerLock();
  }
  function failed() {
    if (mode === 'returning') {
      // Some browsers require a fresh click after releasing pointer lock.
      mode = 'free';
    } else if (mode === 'entering') {
      exit();
      hint('未能锁定鼠标，请允许后再试');
    }
  }
  function lock() {
    if (mode !== 'off' && mode !== 'free') return;
    if (!canvas.requestPointerLock) return hint('当前浏览器不支持锁定鼠标');
    if (document.hidden || !document.hasFocus() || document.querySelector('dialog[open]')) return;
    mode = mode === 'off' ? 'entering' : 'returning';
    try {
      canvas.requestPointerLock()?.catch(failed);
    } catch {
      failed();
    }
  }
  function release() {
    if (mode === 'off') return;
    if (mode === 'entering') return exit();
    mode = 'free';
    if (ownsMouse()) document.exitPointerLock();
  }
  document.addEventListener('pointerlockerror', failed);
  document.addEventListener('pointerlockchange', () => {
    if (ownsMouse()) {
      if (mode === 'off' || mode === 'free') return document.exitPointerLock();
      mode = 'locked';
      document.querySelector<HTMLButtonElement>('#weather-toggle[aria-expanded=true]')?.click();
      document.body.classList.add('immersive');
    } else if (mode === 'locked') {
      // The browser can handle Escape before the key reaches the page.
      exit();
    }
  });
  button.onclick = lock;
  canvas.addEventListener('click', (event) => {
    if (mode === 'free' && !alt && !event.altKey) lock();
  });
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (event.key === 'Alt' && mode !== 'off') {
      event.preventDefault();
      alt = true;
      release();
      return;
    }
    if (event.code === 'Escape' && mode !== 'off') return exit();
    if (event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return;
    if (event.code === 'KeyI') {
      if (mode === 'off') lock();
      else exit();
    }
    // Hand the mouse to menus before their own keyboard shortcuts run.
    if (mode !== 'off' && ['KeyT', 'KeyL', 'KeyB'].includes(event.code)) exit();
  }, true);
  window.addEventListener('keyup', (event) => {
    if (event.key !== 'Alt' || !alt) return;
    alt = false;
    if (mode === 'free') lock();
  });
  function leaveWindow() {
    alt = false;
    release();
  }
  window.addEventListener('blur', leaveWindow);
  // Moving onto the browser toolbar or a second display need not blur the tab.
  document.addEventListener('mouseleave', () => { if (mode === 'free') alt = false; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) leaveWindow(); });
}
