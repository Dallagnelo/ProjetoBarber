import { minutesInTz, timeToMinutes, weekday, ymdInTz, zonedToUtc } from "./time";

export type WorkingRange = { barber_id: string; weekday: number; start_time: string; end_time: string };
export type Busy = { starts_at: string; ends_at: string };
export type Slot = { minutes: number; free: boolean };

/** Horarios de inicio possiveis para um barbeiro num dia, marcando livres e ocupados. */
export function barberSlots(opts: {
  ymd: string;
  tz: string;
  barberId: string;
  hours: WorkingRange[];
  busy: Busy[];
  duration: number;
  interval: number;
  now?: Date;
}): Slot[] {
  const { ymd, tz, barberId, hours, busy, duration, interval } = opts;
  const now = opts.now ?? new Date();
  const wd = weekday(ymd);
  const ranges = hours
    .filter((h) => h.barber_id === barberId && h.weekday === wd)
    .map((h) => [timeToMinutes(h.start_time), timeToMinutes(h.end_time)] as const)
    .sort((a, b) => a[0] - b[0]);

  const busyRanges = busy.map((b) => [new Date(b.starts_at).getTime(), new Date(b.ends_at).getTime()]);
  const isToday = ymdInTz(now, tz) === ymd;
  const nowMin = isToday ? minutesInTz(now, tz) : -1;

  const out: Slot[] = [];
  for (const [start, end] of ranges) {
    for (let m = start; m + duration <= end; m += interval) {
      const s = zonedToUtc(ymd, m, tz).getTime();
      const e = s + duration * 60000;
      const past = isToday && m <= nowMin;
      const overlaps = busyRanges.some(([bs, be]) => s < be && e > bs);
      out.push({ minutes: m, free: !past && !overlaps });
    }
  }
  return out;
}

export function worksOn(barberId: string, ymd: string, hours: WorkingRange[]) {
  const wd = weekday(ymd);
  return hours.some((h) => h.barber_id === barberId && h.weekday === wd);
}
