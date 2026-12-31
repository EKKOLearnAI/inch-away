import { drawStrike } from './lightning.ts';
import { settle, surface } from './accumulation.ts';
import { precipitation } from './precipitation.ts';
import { weatherPanel } from './weather-panel.ts';
import * as T from 'three';
import { cloudAtlas } from './cumulus.ts';
import { skyUniforms as sky } from './sky.ts';
import { advanceHour, daylightHours, morning, solarPosition, type SolarClock } from './solar.ts';

// Percentages except for the solar angles (degrees) and wind (m/s).
const presets = {
  clear: { name: '晴空万里', cover: 0, haze: 0, wind: 2 },
  fair: { name: '晴间多云', cover: 43, haze: 0, wind: 4 },
  cloudy: { name: '阴天', cover: 87, haze: 13, wind: 5 },
  fog: { name: '山雾', cover: 75, haze: 93, wind: 1 },
  rain: { name: '下雨', cover: 91, haze: 33, wind: 6, intensity: 66 },
  snow: { name: '飘雪', cover: 82, haze: 48, wind: 3, intensity: 65 },
  storm: { name: '雷雨', cover: 99, haze: 42, wind: 10, intensity: 88 },
  sunset: { name: '晚霞', cover: 41, haze: 2, wind: 2 },
};
const ranges: Record<string, [string, number, number, string]> = {
  cover: ['云量', 0, 100, '%'],
  intensity: ['降水', 0, 100, '%'],
  wind: ['风速', 0, 16, ' m/s'],
  haze: ['雾量', 0, 100, '%'],
  hour: ['太阳时', 0, 24, ''],
  timeScale: ['时间流速', 0, 240, '×'],
  latitude: ['纬度', -90, 90, '°'],
  dayOfYear: ['日期', 1, 365, ''],
  elevation: ['太阳高度', -90, 90, '°'],
  azimuth: ['太阳方位', -180, 180, '°'],
  brightness: ['亮度', 35, 165, '%'],
};
const fair = { preset: 'fair' };
export interface WeatherSettings extends SolarClock {
  manualSun: boolean;
  preset: string;
  cover: number;
  wind: number;
  intensity: number;
  elevation: number;
  azimuth: number;
  brightness: number;
  haze?: number;
}
export interface WeatherController {
  set(preset: string, adjustments?: Partial<WeatherSettings> & { reset?: boolean }): void;
  reset(): void;
  strike(): void;
  readonly surface: { roof: number; hood: number; road: number; wet: number };
  readonly settings: WeatherSettings;
}

export function createWeather(scene, renderer, camera, capture, handheld) {
  const drops = precipitation(handheld);
  const bake = cloudAtlas(renderer, handheld, sky);
  const params = new URLSearchParams(location.search);
  const initial = params.get('weather');
  const hasPreset = Object.hasOwn(presets, initial);
  const weatherKeys = ['cover', 'intensity', 'wind', 'haze', 'brightness'];
  let manual = hasPreset || weatherKeys.some((key) => params.has(key) && Number.isFinite(+params.get(key)));
  let defaults;
  const groundSnow = new Map();
  const forward = new T.Vector3();
  let settings: WeatherSettings,
    pending = true,
    flash = 0,
    since = 0,
    next = 7,
    time = 0,
    cooldown = 0;
  let rebake;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let refresh = (_clockOnly = false) => {};
  const wake = () => dispatchEvent(new Event('weatherchange'));
  const bakedSun = new T.Vector3(), reflectedSun = new T.Vector3();
  function updateSun() {
    if (!settings.manualSun) Object.assign(settings, solarPosition(settings));
    const { azimuth, elevation } = settings;
    const alt = T.MathUtils.degToRad(elevation), az = T.MathUtils.degToRad(azimuth);
    sky.solarDir.value.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
    sky.atmosphere.value.z = 1 - T.MathUtils.smoothstep(elevation, 4, 26);
    sky.directSun.value = T.MathUtils.smoothstep(elevation, 0, 6);
    sky.night.value = 1 - T.MathUtils.smoothstep(elevation, -12, 1);
    sky.headlights.value = 1 - T.MathUtils.smoothstep(elevation, -2, 4);
  }
  function refreshReflections() {
    reflectedSun.copy(sky.solarDir.value);
    scene.userData.lightVersion = (scene.userData.lightVersion ?? 0) + 1;
  }
  function apply(preset, adjustments: { reset?: boolean } & Record<string, unknown> = {}, resetClock = false) {
    const before = settings;
    const resetPreset = preset !== settings?.preset || adjustments.reset;
    if (resetPreset) {
      settings = { preset, brightness: 100, intensity: 0, ...presets[preset] };
      if (preset === defaults.preset) Object.assign(settings, defaults);
      // Weather changes at portals. Time and any manually composed lighting
      // travel with the player, including on a return trip.
      if (!before || resetClock) Object.assign(settings, morning, { hour: defaults.hour ?? morning.hour, manualSun: false });
      else {
        const { hour, timeScale, latitude, dayOfYear, manualSun, elevation, azimuth } = before;
        Object.assign(settings, { hour, timeScale, latitude, dayOfYear, manualSun, elevation, azimuth });
      }
      next = 6;
      since = 0;
      flash = 0;
    } else settings = { ...settings };
    for (const [key, [, lo, hi]] of Object.entries(ranges)) {
      if (Number.isFinite(+adjustments[key])) settings[key] = T.MathUtils.clamp(+adjustments[key], lo, hi);
    }
    if (resetPreset && preset === 'sunset' && !Number.isFinite(+adjustments.hour)) {
      settings.hour = 12 + Math.max(0, daylightHours(settings) / 2 - 0.75);
      settings.manualSun = false;
    }
    settings.hour %= 24;
    if (Object.keys(morning).some((key) => Number.isFinite(+adjustments[key])) || adjustments.manualSun === false)
      settings.manualSun = false;
    if (Number.isFinite(+adjustments.elevation) || Number.isFinite(+adjustments.azimuth)) {
      const automatic = solarPosition(settings);
      if (!settings.manualSun) {
        if (!Number.isFinite(+adjustments.elevation)) settings.elevation = automatic.elevation;
        if (!Number.isFinite(+adjustments.azimuth)) settings.azimuth = automatic.azimuth;
      }
      settings.manualSun = true;
    }
    const { cover, brightness, haze } = settings;
    const gray = T.MathUtils.smoothstep(cover, 47, 87);
    const mist = haze / 100;
    sky.atmosphere.value.set(gray, mist, 0, 0);
    updateSun();
    // Leave room for pale mist at low values. The last third of the slider
    // reduces the visible range to a few car lengths beyond the chase camera.
    sky.fogExtinction.value = 0.009 * mist + 0.47 * mist ** 7;
    sky.storm.value = preset === 'storm' ? 1 : preset === 'rain' ? 0.49 : 0;
    sky.rain.value = preset === 'rain' || preset === 'storm' ? settings.intensity / 100 : 0;
    renderer.toneMappingExposure = (1.02 * brightness) / 100;
    if (
      !before ||
      preset !== before.preset ||
      ['cover', 'azimuth', 'elevation'].some((k) => before[k] !== settings[k])
    ) {
      // Respond to the light immediately. A dragged slider can send dozens of
      // values a second, so wait for the last one before rebuilding the volume.
      clearTimeout(rebake);
      const invalidate = () => {
        pending = true;
        refreshReflections();
        rebake = undefined;
        wake();
      };
      if (capture || !before || preset !== before.preset || adjustments.reset) invalidate();
      else rebake = setTimeout(invalidate, 130);
    }
    refresh();
    wake();
  }
  function strike() {
    if (cooldown > 0) return;
    camera.getWorldDirection(forward);
    const yaw =
      Math.atan2(forward.x, forward.z) + (Math.random() - 0.5) * Math.min(0.45, camera.aspect * 0.26);
    sky.strike.value.set(Math.sin(yaw), Math.cos(yaw));
    drawStrike(sky.discharge);
    dispatchEvent(new CustomEvent('thunder', { detail: 0.48 + Math.random() * 0.75 }));
    flash = 0.52;
    cooldown = 1.8;
    since = 0;
    next = 7 + Math.random() * 9;
    wake();
  }
  function update(dt, open, local = fair, elapsed = dt) {
    // Resolve the first pose before applying any URL overrides, including in capture mode.
    if (!defaults) {
      defaults = local;
      window.weather = api;
      apply(hasPreset ? initial : local.preset, Object.fromEntries(params));
      if (!capture) refresh = weatherPanel(api, presets, ranges);
    } else if (defaults !== local) {
      // The car carries snow through a portal. Snow on the road stays behind.
      groundSnow.set(defaults, surface.value.z);
      surface.value.z = groundSnow.get(local) ?? 0;
      defaults = local;
      if (!manual) apply(local.preset, { reset: true });
    }
    if (elapsed > 0 && !settings.manualSun && settings.timeScale > 0) {
      settings.hour = advanceHour(settings.hour, elapsed, settings.timeScale);
      updateSun();
      // Share the live direction between shaders. Only rebake the expensive
      // volume after about 4° of travel, and probes after half a degree.
      if (!rebake) {
        const direction = sky.solarDir.value;
        if (reflectedSun.distanceToSquared(direction) > 0.000076) refreshReflections();
        if (settings.cover > 0 && settings.elevation > -10 && bakedSun.distanceToSquared(direction) > 0.00487)
          pending = true;
      }
      refresh(true);
    }
    const changing = settle(dt, settings);
    if (pending) {
      bake(settings.cover / 100);
      bakedSun.copy(sky.solarDir.value);
      pending = false;
    }
    sky.skyOpen.value = open;
    time += dt;
    const { wind, preset } = settings;
    drops.update(dt, settings);
    // Keep the sheltered woodland still on a parked default view.
    const drift =
      wind > 0 && settings.cover > 0 && (open > 0.08 || preset !== 'fair' || wind !== presets.fair.wind);
    if (drift) sky.cloudShift.value += dt * wind * 0.0012;
    sky.windSpeed.value = wind;
    sky.rainTime.value = time;
    since += dt;
    cooldown = Math.max(0, cooldown - dt);
    if (preset === 'storm' && since >= next && !reduced.matches) strike();
    flash = Math.max(0, flash - dt);
    const age = 0.52 - flash;
    sky.atmosphere.value.w =
      flash > 0
        ? 0.82 * Math.exp(-age * 11) + 0.31 * Math.exp(-((age - 0.123) ** 2) / 0.0018) + (0.18 * flash) / 0.52
        : 0;
    return (
      changing ||
      drift ||
      cooldown > 0 ||
      (preset === 'storm' && !reduced.matches) ||
      sky.rain.value > 0 ||
      (preset === 'snow' && settings.intensity > 0)
    );
  }
  const api: WeatherController = {
    set(preset, adjustments) {
      if (!Object.hasOwn(presets, preset)) return;
      if (preset !== settings.preset || adjustments?.reset || !adjustments ||
          weatherKeys.some((key) => Object.hasOwn(adjustments, key))) manual = true;
      apply(preset, adjustments);
    },
    reset() {
      manual = false;
      apply(defaults.preset, { reset: true }, true);
    },
    strike,
    get surface() {
      const { x: roof, y: hood, z: road, w: wet } = surface.value;
      return { roof, hood, road, wet };
    },
    get settings() {
      return { ...settings };
    },
  };
  return {
    update,
    drops,
    get headlights() { return sky.headlights.value; },
    get clockFps() { return settings.manualSun || !settings.timeScale ? 0 : Math.min(30, Math.ceil(settings.timeScale / 6)); },
    get precipitating() {
      return sky.rain.value > 0 || (settings.preset === 'snow' && settings.intensity > 0);
    },
  };
}
