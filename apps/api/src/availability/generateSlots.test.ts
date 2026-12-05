import { describe, expect, it } from 'vitest';
import { generateSlots } from './generateSlots.js';
import { isValidTimeZone } from './timeZone.js';

describe('generateSlots timezone handling', () => {
  it('keeps UTC wall times unchanged', () => {
    const slots = generateSlots({
      from: '2026-05-04',
      to: '2026-05-04',
      timezone: 'UTC',
      slotDurationMinutes: 60,
      weeklyTemplate: { mon: [{ start: '09:00', end: '12:00' }] }
    });

    expect(slots.map((slot) => slot.toISOString())).toEqual([
      '2026-05-04T09:00:00.000Z',
      '2026-05-04T10:00:00.000Z',
      '2026-05-04T11:00:00.000Z'
    ]);
  });

  it('converts a clinic-local window in Asia/Kolkata to UTC', () => {
    const slots = generateSlots({
      from: '2026-05-04',
      to: '2026-05-04',
      timezone: 'Asia/Kolkata',
      slotDurationMinutes: 60,
      weeklyTemplate: { mon: [{ start: '09:00', end: '12:00' }] }
    });

    expect(slots.map((slot) => slot.toISOString())).toEqual([
      '2026-05-04T03:30:00.000Z',
      '2026-05-04T04:30:00.000Z',
      '2026-05-04T05:30:00.000Z'
    ]);
  });

  it('applies the New York daylight-saving offset', () => {
    const winter = generateSlots({
      from: '2026-01-05',
      to: '2026-01-05',
      timezone: 'America/New_York',
      slotDurationMinutes: 60,
      weeklyTemplate: { mon: [{ start: '09:00', end: '10:00' }] }
    });
    const summer = generateSlots({
      from: '2026-07-06',
      to: '2026-07-06',
      timezone: 'America/New_York',
      slotDurationMinutes: 60,
      weeklyTemplate: { mon: [{ start: '09:00', end: '10:00' }] }
    });

    expect(winter[0].toISOString()).toBe('2026-01-05T14:00:00.000Z');
    expect(summer[0].toISOString()).toBe('2026-07-06T13:00:00.000Z');
  });

  it('skips wall times removed by a DST jump', () => {
    const slots = generateSlots({
      from: '2026-03-08',
      to: '2026-03-08',
      timezone: 'America/New_York',
      slotDurationMinutes: 30,
      weeklyTemplate: { sun: [{ start: '02:00', end: '04:00' }] }
    });

    expect(slots.map((slot) => slot.toISOString())).toEqual([
      '2026-03-08T07:00:00.000Z',
      '2026-03-08T07:30:00.000Z'
    ]);
  });

  it('rejects invalid IANA timezones', () => {
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Not/A_Zone')).toBe(false);
  });
});
