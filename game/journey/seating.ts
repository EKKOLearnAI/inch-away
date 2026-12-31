import type { Walker } from './walking.ts';

export type TravelerChoice = 'original' | 'girl';
export const companion = (driver: TravelerChoice): TravelerChoice => driver === 'original' ? 'girl' : 'original';

export type SeatChange = { kind: 'exit' | 'board'; progress: number };
export const durations = { exit: 0.86, board: 0.72 };

export function seating(driver: TravelerChoice, walker?: Walker | null) {
  const passenger = companion(driver);
  const change = walker?.change;
  let flight = walker ? 1 : 0;
  if (change?.kind === 'board') flight = 1 - change.progress;
  if (change?.kind === 'exit') flight = change.progress;
  const outside = !flight ? null : passenger;
  return { driver, passenger, outside, flight };
}

export type Seating = ReturnType<typeof seating>;
