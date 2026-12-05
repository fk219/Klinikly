const dateKeyFormatterCache = new Map<string, Intl.DateTimeFormat>();
const wallClockFormatterCache = new Map<string, Intl.DateTimeFormat>();

const dateKeyFormatter = (timeZone: string) => {
  const cached = dateKeyFormatterCache.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  dateKeyFormatterCache.set(timeZone, formatter);
  return formatter;
};

const wallClockFormatter = (timeZone: string) => {
  const cached = wallClockFormatterCache.get(timeZone);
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
  wallClockFormatterCache.set(timeZone, formatter);
  return formatter;
};

const wallClock = (date: Date, timeZone: string) => {
  const parts = wallClockFormatter(timeZone).formatToParts(date);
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
    wallClockFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
};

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

export const dateKeyInTimeZone = (value: string | Date, timeZone = 'UTC'): string => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  try {
    const parts = dateKeyFormatter(timeZone).formatToParts(date);
    const lookup = new Map(parts.map((part) => [part.type, part.value]));
    return `${lookup.get('year')}-${lookup.get('month')}-${lookup.get('day')}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
};

export const addDaysToDateKey = (dateKey: string, days: number): string => {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export const formatDateKey = (
  dateKey: string,
  options: Intl.DateTimeFormatOptions,
  locale = 'en-US'
): string =>
  new Date(`${dateKey}T12:00:00.000Z`).toLocaleDateString(locale, {
    ...options,
    timeZone: 'UTC'
  });

export const formatTimeInTimeZone = (
  value: string | Date,
  timeZone = 'UTC',
  options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }
): string => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return date.toLocaleTimeString('en-US', { ...options, timeZone });
  } catch {
    return date.toLocaleTimeString('en-US', options);
  }
};
