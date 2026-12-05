import type { WeeklyTemplate } from '../db/models/AvailabilityRule.js';
import { zonedDateTimeToUtc } from './timeZone.js';

const dayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

const parseDate = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
};

const addMinutes = (date: Date, minutes: number) => new Date(date.getTime() + minutes * 60_000);

const parseTime = (time: string) => {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
};

const clockTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export const generateSlots = (params: {
  from: string;
  to: string;
  timezone: string;
  slotDurationMinutes: number;
  weeklyTemplate: WeeklyTemplate;
}) => {
  const fromDate = parseDate(params.from);
  const toDate = parseDate(params.to);

  const out: Date[] = [];
  for (let d = new Date(fromDate); d.getTime() <= toDate.getTime(); d = addMinutes(d, 24 * 60)) {
    const dateKey = d.toISOString().slice(0, 10);
    const dayKey = dayKeys[d.getUTCDay()];
    const windows = params.weeklyTemplate[dayKey] ?? [];

    for (const w of windows) {
      const startMinutes = parseTime(w.start);
      const endMinutes = parseTime(w.end);
      if (endMinutes <= startMinutes) continue;

      for (
        let minute = startMinutes;
        minute + params.slotDurationMinutes <= endMinutes;
        minute += params.slotDurationMinutes
      ) {
        const instant = zonedDateTimeToUtc(dateKey, clockTime(minute), params.timezone);
        // A DST jump can remove a wall-clock slot. Skip it rather than
        // inventing a UTC time the clinic never offered.
        if (instant) out.push(instant);
      }
    }
  }

  return out;
};
