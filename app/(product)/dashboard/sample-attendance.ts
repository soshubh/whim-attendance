import type { DashboardAttendanceLog } from "./dashboard-shared";

export function sampleAttendance(isOff: (date: string) => boolean, todayKey: string) {
  const rows: DashboardAttendanceLog[] = [];
  // Stable across reloads so calendar comparisons use the same records.
  let seed = 202611;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  const date = new Date("2026-11-01T00:00:00Z");
  for (; date.getTime() < Date.UTC(2027, 1, 1); date.setUTCDate(date.getUTCDate() + 1)) {
    const key = date.toISOString().slice(0, 10);
    const add = (event_type: DashboardAttendanceLog["event_type"], minutes: number, leave_category: string | null = null) => {
      const time = new Date(minutes * 60000).toISOString().slice(11, 19);
      rows.push({ id: -rows.length - 1, event_type, event_time: key + "T" + time,
        leave_category, event_label: null });
    };
    // Keep the other seeded days stable when today changes.
    const off = isOff(key) || date.getUTCDay() === 0;
    const choice = off ? null : random();
    if (key === todayKey || key === "2026-12-26" || key === "2026-12-27") {
      add("IN", 9 * 60);
      add("OUT", 17 * 60);
      continue;
    }
    if (choice === null) continue;
    if (choice < 0.12) {
      add("LEAVE", 0, choice < 0.06 ? "Casual Leave" : "Earned Leave");
    } else if (choice < 0.30) {
      add("WFH", 0);
    } else {
      add("IN", 9 * 60);
      add("OUT", 17 * 60);
    }
  }
  return rows;
}
