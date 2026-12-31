// Local solar time. East is +X and north is -Z. A fixed day of the year
// lets the same drive repeat at the same light, even after midnight.
const radians = Math.PI / 180;
export const morning = { hour: 9, timeScale: 24, latitude: 35, dayOfYear: 81 };
export type SolarClock = typeof morning;

export function advanceHour(hour: number, elapsedSeconds: number, timeScale: number) {
  return (hour + elapsedSeconds * timeScale / 3600) % 24;
}

function declinationAt(dayOfYear: number) {
  const tilt = 23.44 * radians;
  return Math.asin(Math.sin(tilt) * Math.sin(2 * Math.PI * (dayOfYear - 81) / 365));
}

// Hour angle at the geometric horizon. Clamping covers polar day and night.
export function daylightHours({ latitude, dayOfYear }: SolarClock) {
  const cosAngle = -Math.tan(latitude * radians) * Math.tan(declinationAt(dayOfYear));
  return Math.acos(Math.min(1, Math.max(-1, cosAngle))) * 24 / Math.PI;
}

export function solarPosition({ hour, latitude, dayOfYear }: SolarClock) {
  const declination = declinationAt(dayOfYear);
  const phi = latitude * radians;
  const angle = (hour - 12) * 15 * radians;
  const noon = Math.cos(declination) * Math.cos(angle);
  const east = -Math.cos(declination) * Math.sin(angle);
  const north = Math.sin(declination) * Math.cos(phi) - noon * Math.sin(phi);
  const up = Math.sin(declination) * Math.sin(phi) + noon * Math.cos(phi);
  return {
    elevation: Math.atan2(up, Math.hypot(north, east)) / radians,
    azimuth: Math.atan2(east, north) / radians,
  };
}

export function solarTime(hour: number) {
  const minutes = Math.floor(hour * 60) % 1440;
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}
