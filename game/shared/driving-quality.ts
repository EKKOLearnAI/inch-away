// Measure only frames requested at driving cadence. Idle animation can be
// intentionally limited to 30 Hz, so it must never trigger a downshift.
const scales = [1, 0.84, 0.74] as const;

function region(s: number) {
  if (s < 126) return 'woods';
  if (s >= 935 && s < 1365) return 'snow';
  if (s >= 1365 && s < 1903) return 'grove';
  return '';
}

export function drivingQuality() {
  let previous = '',
    level = 0,
    frames = 0,
    elapsed = 0,
    stable = 0;

  return (s: number, dt: number, speed: number): number => {
    const area = region(s);
    // Stopping can cancel the next frame. Restore full size on this draw.
    if (!area || !dt || !speed || previous !== area) {
      level = frames = elapsed = stable = 0;
      previous = area;
    }
    if (!area || !dt || Math.abs(speed) < 0.45) return scales[level];

    elapsed += dt;
    frames++;
    if (elapsed >= 0.65) {
      const fps = frames / elapsed;
      // Recover slowly. A single smooth window at a smaller size does not
      // mean the original resolution can be sustained.
      stable = fps > 59 ? stable + elapsed : 0;
      if (fps < 54) level = Math.min(level + 1, scales.length - 1);
      else if (level && stable >= 6) {
        level--;
        stable = 0;
      }
      elapsed = frames = 0;
    }
    return scales[level];
  };
}
