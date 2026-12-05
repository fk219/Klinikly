const formatterCache = new Map<string, Intl.DateTimeFormat>();

type WallClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const formatterFor = (timeZone: string) => {
  const cached = formatterCache.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
};

const wallClock = (date: Date, timeZone: string): WallClock => {
  const parts = formatterFor(timeZone).formatToParts(date);
  const lookup = new Map(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(lookup.get('year')),
    month: Number(lookup.get('month')),
    day: Number(lookup.get('day')),
    hour: Number(lookup.get('hour')),
    minute: Number(lookup.get('minute')),
    second: Number(lookup.get('second'))
  };
};

const offsetMs = (date: Date, timeZone: string) => {
  const local = wallClock(date, timeZone);
  const asUtc = Date.UTC(
    local.year,
    local.month - 1,
    local.day,
    local.hour,
    local.minute,
    local.second
  );
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
};

export const isValidTimeZone = (timeZone: string): boolean => {
  try {
    formatterFor(timeZone);
    return true;
  } catch {
    return false;
  }
};

/**
 * Convert a local wall clock in an IANA timezone to the UTC instant. Returns
 * null for a wall time that does not exist because a DST jump skipped it.
 */
export const zonedDateTimeToUtc = (
  dateKey: string,
  time: string,
  timeZone: string
): Date | null => {
  const [year, month, day] = dateKey.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  if ([year, month, day, hour, minute].some((value) => !Number.isFinite(value))) {
    return null;
  }

  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let instant = wallAsUtc - offsetMs(new Date(wallAsUtc), timeZone);
  instant = wallAsUtc - offsetMs(new Date(instant), timeZone);

  const check = wallClock(new Date(instant), timeZone);
  if (
    check.year !== year ||
    check.month !== month ||
    check.day !== day ||
    check.hour !== hour ||
    check.minute !== minute
  ) {
    return null;
  }

  return new Date(instant);
};

export const addDaysToDateKey = (dateKey: string, days: number): string => {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export const dateKeyInTimeZone = (date: Date, timeZone: string): string => {
  const local = wallClock(date, timeZone);
  return `${local.year}-${String(local.month).padStart(2, '0')}-${String(local.day).padStart(2, '0')}`;
};

export const startOfLocalDayUtc = (dateKey: string, timeZone: string): Date => {
  const start =
    zonedDateTimeToUtc(dateKey, '00:00', timeZone) ??
    zonedDateTimeToUtc(dateKey, '01:00', timeZone);
  if (start) return start;

  // A malformed date should still fail closed rather than returning "now".
  return new Date(`${dateKey}T00:00:00.000Z`);
};

export const endOfLocalDayUtc = (dateKey: string, timeZone: string): Date =>
  new Date(
    startOfLocalDayUtc(addDaysToDateKey(dateKey, 1), timeZone).getTime() - 1
  );
