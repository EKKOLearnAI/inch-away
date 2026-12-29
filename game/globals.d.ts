// Build flags injected by Vite and the standalone episode bundlers.
declare const __APP_SHELL__: boolean, __LANDSCAPE__: boolean, __COAST__: boolean;
declare const __THIRD__: boolean, __FOURTH__: boolean, __FIFTH__: boolean, __ENCHANTED__: boolean;
declare const __JOURNEY_VIEWS__: Record<string, string>;

interface Window {
  inchAway: { active: boolean; onActivity(listener: (active: boolean) => void): unknown };
  maps: Record<string, string>;
  gameAudio: { birds: string };
  pigments: Record<string, string>;
  thumbnails: Record<string, string>;
  sceneReady: boolean;
  ready: boolean;
  weather: import('./shared/weather.ts').WeatherController;
  // Diagnostic hooks exist only in test / recording builds.
  episode?: object;
  exhibit?: object;
  journey?: object;
  setDirt?: (amount: number) => void;
  setPose?: (x: number, z: number, yaw?: number, spin?: number, lift?: number, zoom?: number) => void;
  viewScene?: (shot?: number, spin?: number, lift?: number, zoom?: number) => void;
  drawFrame?: (dt: number) => number;
}
interface WindowEventMap { thunder: CustomEvent<number> }
type XYZ = [number, number, number];
