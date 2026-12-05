// Guards for schedule fields that arrive in backup and import files.
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function safeScheduledTime(value: unknown): string {
  return typeof value === 'string' && TIME.test(value) ? value : '08:00';
}

export function safeIntervalDays(value: unknown): number | null {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 1 && n <= 3650 ? n : null;
}
