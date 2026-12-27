// Attendance uses Indian civil time. India has no daylight saving transitions.
export const APP_TIMEZONE = "Asia/Kolkata";
const offset = "+05:30";
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function attendanceInstant(timestamp: string) {
  // Legacy manual entries may have a local time without an explicit offset.
  return new Date(/(?:Z|[+-]\d\d:\d\d)$/i.test(timestamp) ? timestamp : timestamp + offset);
}

export function attendanceDateKey(timestamp: string) {
  return calendar.format(attendanceInstant(timestamp));
}

export function attendanceMonthStart(month: string, delta = 0) {
  const [year, number] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, number - 1 + delta, 1));
  return attendanceInstant(first.toISOString().slice(0, 10) + "T00:00:00").toISOString();
}
