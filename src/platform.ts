import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

type Listener = (active: boolean) => void;

// App state and WebView visibility can change in either order on a phone.
export function createLifecycle() {
  let foreground = true;
  let pageVisible = true;
  let active = !document.hidden;
  const listeners = new Set<Listener>();
  function refresh() {
    const next = foreground && pageVisible && !document.hidden;
    if (active === next) return;
    active = next;
    for (const fn of listeners) fn(active);
  }

  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('pagehide', () => { pageVisible = false; refresh(); });
  window.addEventListener('pageshow', () => { pageVisible = true; refresh(); });

  if (Capacitor.isNativePlatform()) {
    void App.addListener('appStateChange', ({ isActive }) => {
      foreground = isActive;
      refresh();
    });
  }
  if (Capacitor.getPlatform() === 'android') {
    void App.addListener('backButton', () => {
      const menu = document.querySelector<HTMLDialogElement>('#models[open], #segments[open]');
      if (menu) return menu.close();
      if (document.querySelector('#weather-toggle[aria-expanded="true"]')) {
        document.getElementById('weather-close')?.click();
        return;
      }
      void App.minimizeApp();
    });
  }
  return {
    get active() { return active; },
    onActivity(fn: Listener) {
      listeners.add(fn);
      if (!active) fn(false);
      return () => listeners.delete(fn);
    },
  };
}
