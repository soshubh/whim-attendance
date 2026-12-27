import { activityDays, activityFilters } from "../activity-days";
import { useState } from "react";
import { Dropdown } from "@/app/components/dropdown";
import type { CalendarCell } from "../dashboard-shared";

const ranges = ["Month", "Week", "Day", "Year"] as const;
export type CalendarRange = typeof ranges[number];

export function ViewControls({ range, activity, onRange, onActivity }: {
  range: CalendarRange;
  activity: boolean;
  onRange: (range: CalendarRange) => void;
  onActivity: (activity: boolean) => void;
}) {
  return (
    <div className="attendance-views" role="group" aria-label="Attendance view">
      <Dropdown aria-label="Calendar range" value={range}
        onChange={event => onRange(event.target.value as CalendarRange)}>
        {ranges.map(value => <option key={value}>{value}</option>)}
      </Dropdown>
      <button type="button" title="Calendar" aria-label="Calendar" aria-pressed={!activity}
        onClick={() => onActivity(false)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M7 3v4m10-4v4M3 10h18M7 14h2m3 0h2m-7 3h2" />
        </svg>
      </button>
      <button type="button" title="Activity list" aria-pressed={activity}
        onClick={() => onActivity(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 6l2 2 3-4m3 2h10M3 13l2 2 3-4m3 2h10M4 20h2m5 0h10" />
        </svg>
        Activity
      </button>
    </div>
  );
}

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
});

export function AttendanceAgenda({ days, activity, range, selected, onSelect, loading }: {
  days: CalendarCell[];
  activity: boolean;
  range: CalendarRange;
  selected: string | null;
  onSelect: (date: string, current: boolean) => void;
  loading: boolean;
}) {
  const [filter, setFilter] = useState("All activity");
  const [order, setOrder] = useState("Newest first");
  const rows = activity ? activityDays(days, filter, order) : days;

  return (
    <section className="attendance-agenda" aria-label={activity ? "Activity" : range}>
      <div className="attendance-agenda-tools">
        {activity ? <>
          <Dropdown aria-label="Filter days" value={filter} onChange={e => setFilter(e.target.value)}>
            {activityFilters.map(value =>
              <option key={value}>{value}</option>)}
          </Dropdown>
          <Dropdown aria-label="Sort by date" value={order} onChange={e => setOrder(e.target.value)}>
            <option>Newest first</option>
            <option>Oldest first</option>
          </Dropdown>
        </> : <strong>{range === "Day" ? "Daily attendance" : "Weekly attendance"}</strong>}
      </div>
      <div className="attendance-agenda-days" key={days[0]?.dateKey}>
        {loading ? <p role="status">Loading attendance…</p> : !rows.length ?
          <p role="status">No matching activity for this {range.toLowerCase()}.</p> :
          rows.map(day => (
            <button type="button" key={day.dateKey} className="attendance-agenda-day"
              aria-pressed={selected === day.dateKey} aria-current={day.isToday ? "date" : undefined}
              onClick={() => onSelect(day.dateKey, day.inCurrentMonth)}>
              <strong>{dateLabel.format(new Date(day.dateKey))}</strong>
              <span className="attendance-agenda-events">
                {day.badges.length ? day.badges.map((badge, index) => (
                  <span key={index} className={`app-attendance-date-detail is-${badge.tone}`}>{badge.label}</span>
                )) : "No activity"}
              </span>
              <span aria-hidden="true">›</span>
            </button>
          ))}
      </div>
    </section>
  );
}
