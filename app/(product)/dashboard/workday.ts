import { attendanceDateKey, attendanceInstant } from "@/lib/attendance-time";
import type { DashboardAttendanceLog } from "./dashboard-shared";

export function durationLabel(ms: number) {
  const minutes = Math.floor(ms / 60000);
  return Math.floor(minutes / 60) + "h " + minutes % 60 + "m";
}

export function workday(rows: DashboardAttendanceLog[], now: number, today: boolean) {
  const sessions: [number, number][] = [];
  let start: number | undefined;
  const events = rows
    .filter(row => row.event_type === "IN" || row.event_type === "OUT")
    .map(row => ({ type: row.event_type, time: attendanceInstant(row.event_time).getTime() }))
    .filter(event => event.time <= now)
    .sort((a, b) => a.time - b.time);

  for (const { type, time } of events) {
    if (type === "IN") start ??= time;
    else if (start !== undefined) {
      sessions.push([start, time]);
      start = undefined;
    }
  }
  if (today && start !== undefined) sessions.push([start, now]);
  const total = sessions.reduce((sum, [a, b]) => sum + b - a, 0);
  return { sessions, total, start, last: events.at(-1) };
}

// Each completed day contributes one arrival and departure, even across breaks.
export function averageDay(rows: DashboardAttendanceLog[], today: string, now: number) {
  const groups = new Map<string, DashboardAttendanceLog[]>();
  for (const row of rows) {
    if (row.event_type !== "IN" && row.event_type !== "OUT") continue;
    const key = attendanceDateKey(row.event_time);
    if (!key.startsWith(today.slice(0, 7)) || key > today) continue;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  let start = 0, end = 0, count = 0;
  for (const [key, group] of groups) {
    const day = workday(group, now, false);
    if (day.start !== undefined || !day.total) continue;
    const midnight = attendanceInstant(key + "T00:00:00").getTime();
    start += day.sessions[0][0] - midnight;
    end += day.sessions[day.sessions.length - 1][1] - midnight;
    count++;
  }
  if (!count) return null;
  const mean = (sum: number) => Math.round(sum / count / 60000) * 60000;
  return { start: mean(start), end: mean(end) };
}
