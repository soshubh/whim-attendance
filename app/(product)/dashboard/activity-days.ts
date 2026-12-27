import type { CalendarCell } from "./dashboard-shared";

export const activityFilters = [
  "All activity", "Present", "Check-in", "Check-out", "Leave", "Work from home", "Weekly off",
];

export function activityDays(days: CalendarCell[], filter: string, order: string) {
  const rows = days.filter(day => {
    switch (filter) {
      case "Present": return day.hasPresent;
      case "Leave": return day.hasLeave;
      case "Work from home": return day.hasWfh;
      case "Weekly off": return day.hasWeeklyOff;
      case "Check-in": return day.badges.some(b => b.tone === "present-in");
      case "Check-out": return day.badges.some(b => b.tone === "present-out");
      default: return day.badges.length > 0;
    }
  });
  return order === "Newest first" ? rows.reverse() : rows;
}
