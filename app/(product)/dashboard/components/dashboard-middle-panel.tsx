import { useEffect, useRef, useState } from "react";
import type { CalendarCell } from "../dashboard-shared";
import { DashboardDateCard } from "./dashboard-date-card";
import { DashboardSurfaceCard } from "./dashboard-surface-card";
import { DashboardWeekdayCell } from "./dashboard-weekday-cell";

type DashboardMiddlePanelProps = {
  dayLabels: string[];
  calendarCells: CalendarCell[];
  calendarRowCount: number;
  loadingMonth: boolean;
  selectedDateKey: string | null;
  onDateClick: (dateKey: string, inCurrentMonth: boolean) => void;
};

export function DashboardMiddlePanel({
  dayLabels,
  calendarCells,
  calendarRowCount,
  loadingMonth,
  selectedDateKey,
  onDateClick,
}: DashboardMiddlePanelProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [mobileLimit, setMobileLimit] = useState<number | null>(null);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const mobile = window.matchMedia("(max-width: 720px)");
    function updateLimit() {
      const rowHeight = grid!.clientHeight / calendarRowCount;
      // Reserve the date, overflow chip and breathing room before adding rows.
      const chip = parseFloat(getComputedStyle(grid!).getPropertyValue("--whim-chip-height")) || 16;
      setMobileLimit(mobile.matches ? Math.max(1, Math.floor((rowHeight - 36 - chip) / (chip + 2))) : null);
    }
    const observer = new ResizeObserver(updateLimit);
    observer.observe(grid);
    const styles = new MutationObserver(updateLimit);
    const canvas = grid.closest("#whim-workspace")?.parentElement;
    if (canvas) styles.observe(canvas, { attributes: true, attributeFilter: ["style"] });
    mobile.addEventListener("change", updateLimit);
    updateLimit();
    return () => {
      observer.disconnect();
      styles.disconnect();
      mobile.removeEventListener("change", updateLimit);
    };
  }, [calendarRowCount]);

  return (
    <section className="app-attendance-calendar-shell">
      <DashboardSurfaceCard variant="calendar" className="app-attendance-calendar-card">
        <div className="app-attendance-weekday-grid">
          {dayLabels.map((label) => (
            <DashboardWeekdayCell key={label} label={label} />
          ))}
        </div>

        <div
          ref={gridRef}
          className={`app-attendance-date-grid${loadingMonth ? " is-loading" : ""}`}
          style={{ gridTemplateRows: `repeat(${calendarRowCount}, minmax(0, 1fr))` }}
        >
          {calendarCells.map((cell) => (
            <DashboardDateCard
              key={cell.dateKey}
              cell={cell}
              mobileLimit={mobileLimit}
              isSelected={cell.dateKey === selectedDateKey}
              onClick={onDateClick}
            />
          ))}
        </div>
      </DashboardSurfaceCard>
    </section>
  );
}
