import type { IsoDate, IsoTimestamp } from '@/types/erp';

/** Work dates and punch times are always read in plant time, not browser time. */
export const PLANT_TIME_ZONE = 'Asia/Manila';
const PLANT_OFFSET = '+08:00';

const fmt = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: PLANT_TIME_ZONE, ...options });

const time = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const clock = fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const longDate = fmt({ weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
const shortDate = fmt({ month: 'short', day: '2-digit', year: 'numeric' });
const dayKey = new Intl.DateTimeFormat('en-CA', {
  timeZone: PLANT_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export const EMPTY_PUNCH = '--:--';

export const formatPunch = (value: IsoTimestamp | null) => (value ? time.format(new Date(value)) : EMPTY_PUNCH);
export const formatClock = (value: Date) => clock.format(value);
export const formatLongDate = (value: Date) => longDate.format(value);
export const formatDateTime = (value: IsoTimestamp) =>
  `${shortDate.format(new Date(value))}, ${clock.format(new Date(value))}`;
export const toWorkDate = (value: Date): IsoDate => dayKey.format(value);
export const formatDate = (value: IsoDate) => shortDate.format(new Date(`${value}T12:00:00${PLANT_OFFSET}`));

export function shiftDate(date: IsoDate, days: number): IsoDate {
  return toWorkDate(new Date(Date.parse(`${date}T12:00:00${PLANT_OFFSET}`) + days * 86_400_000));
}

/** Czeth sends wall-clock "08:02" or the "--:--" placeholder. */
export function normalizePunch(workDate: IsoDate, raw: string): IsoTimestamp | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(raw)) return null;
  return new Date(`${workDate}T${raw}:00${PLANT_OFFSET}`).toISOString();
}

export function formatRelative(value: IsoTimestamp, now: number): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(value)) / 1000));
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}
