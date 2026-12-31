import type { Walker } from './walking.ts';

export type TravelerChoice = 'original' | 'girl';
export const companion = (driver: TravelerChoice): TravelerChoice => driver === 'original' ? 'girl' : 'original';

export type SeatChange =
  | { kind: 'exit' | 'board' | 'swap'; progress: number }
  | { kind: 'return'; progress: number; landing: Walker };

export const durations = { exit: 0.86, board: 0.72, return: 0.78, swap: 1.82 };

// Keep the old driver at the wheel until the passenger is back. During
// the exchange the old driver leaves and the passenger slides across.
// Both the cabin and the outdoor models use this same visibility decision.
export function seating(driver: TravelerChoice, walker?: Walker | null) {
  const passenger = companion(driver);
  const change = walker?.change;
  const exchange = change?.kind === 'swap' ? change.progress : 0;
  let flight = walker ? 1 : 0;
  if (change?.kind === 'board' || change?.kind === 'return') flight = 1 - change.progress;
  if (change?.kind === 'exit') flight = change.progress;
  if (change?.kind === 'swap') flight = Math.max(0, Math.min(1, (exchange - 0.23) / 0.61));
  const outside = !flight ? null : change?.kind === 'swap' ? driver : passenger;
  return { driver, passenger, outside, exchange, flight };
}

export type Seating = ReturnType<typeof seating>;
