import { useState } from "react";
import { APP_TIMEZONE, attendanceDateKey, attendanceInstant } from "@/lib/attendance-time";
import type { DashboardStatSummary } from "../dashboard-shared";
import { durationLabel, type averageDay, type workday } from "../workday";

const clock = new Intl.DateTimeFormat("en-US", {
  timeZone: APP_TIMEZONE, hour: "numeric", minute: "2-digit",
});
const time = (ms: number) => clock.format(ms).replace(/\s/g, "").toLowerCase();
const hour = 3600000;
function shiftLabel(start: number, end: number) {
  const compact = (ms: number) => time(ms).replace(":00", "");
  if (compact(start).endsWith("am") && compact(end).endsWith("pm")) {
    return compact(start).slice(0, -2) + "–" + compact(end).slice(0, -2);
  }
  return compact(start) + "–" + compact(end);
}

export function WorkdaySummary({ monthKey, monthLabel, average, desktop, day, now, today, stats, total, onPunch, loading, loadingTotals }: {
  monthKey: string;
  monthLabel: string;
  average: ReturnType<typeof averageDay>;
  desktop: boolean;
  day: ReturnType<typeof workday>;
  now: number;
  today: string;
  stats: DashboardStatSummary;
  total: number;
  loading: boolean;
  loadingTotals: boolean;
  onPunch: (type: "IN" | "OUT", time: string) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const showTimeline = !desktop || today.startsWith(monthKey);
  const planned = monthKey > today.slice(0, 7);
  const active = day.start !== undefined;
  const midnight = attendanceInstant(today + "T00:00:00").getTime();
  const guide = average ? {
    start: midnight + average.start, end: midnight + average.end,
  } : null;
  const from = Math.min(guide?.start ?? Infinity, day.sessions[0]?.[0] ?? Infinity) < midnight + 6 * hour ? midnight : midnight + 6 * hour;
  const to = from === midnight || Math.max(guide?.end ?? 0, day.sessions.at(-1)?.[1] ?? 0) > midnight + 22 * hour
    ? midnight + 24 * hour : midnight + 22 * hour;
  const percent = (value: number) => 100 * value / (to - from) + "%";

  async function punch() {
    const instant = new Date();
    if (attendanceDateKey(instant.toISOString()) !== today) {
      setError("The date has changed. Refresh before recording attendance.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onPunch(active ? "OUT" : "IN", new Intl.DateTimeFormat("en-GB", {
        timeZone: APP_TIMEZONE, hour: "2-digit", minute: "2-digit",
      }).format(instant));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save attendance.");
    } finally {
      setSaving(false);
    }
  }

  const days = (count: number) => loadingTotals ? "…" : count + (count === 1 ? " day" : " days");
  return (
    <section className="workday" aria-label="Attendance overview">
      <div className="worked-month">
        <span>Hours worked{!desktop && " · " + monthLabel}</span>
        <strong>{loadingTotals ? "…" : durationLabel(total)}</strong>
      </div>
      <div className="workday-now">
        {!showTimeline && <span>Today</span>}
        <button disabled={saving || loading} onClick={punch}>
          {saving ? "Saving…" : active ? "Check out" : "Check in"}
        </button>
        {error && <small role="alert">{error}</small>}
      </div>
      <div className="workday-report">
          {!showTimeline && <div className="workday-period">
            <strong>{monthLabel}</strong>
            <span>{planned ? "Planned attendance" : "Attendance summary"}</span>
          </div>}
          <div className="workday-plot" aria-hidden={!showTimeline}>
            <div><span>{day.sessions.length ? "In " + time(day.sessions[0][0]) : "No check-in yet"}</span>
              <span>{!active && day.last ? "Out " + time(day.last.time) : "Now " + time(now)}</span>
              {showTimeline && guide && <small className="shift-key">Your average day, {shiftLabel(guide.start, guide.end)}</small>}
            </div>
            <div className="workday-track" aria-hidden="true">
              {showTimeline && guide && <span className="shift-window" style={{ left: percent(guide.start - from), width: percent(guide.end - guide.start) }} />}
              {showTimeline && day.sessions.map(([a,b], i) => <i key={i} style={{ left: percent(a-from), width: percent(b-a) }} />)}
            </div>
            <div>{Array.from({length: 5}, (_, i) => <small key={i}>{time(from + (to-from)*i/4).replace(":00","")}</small>)}</div>
          </div>
        <div className="workday-totals">
          <span>{planned ? "In office" : "Present"} <b>{days(stats.presentDays)}</b></span>
          <span>Leave <b>{days(stats.leaveDays)}</b></span>
          <span>Work from home <b>{days(stats.wfhDays)}</b></span>
        </div>
      </div>
    </section>
  );
}
