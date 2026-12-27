import type { CalendarCell } from "../dashboard-shared";

function compactLabel({ tone, label }: CalendarCell["badges"][number]) {
  switch (tone) {
    case "weekoff": return "Weekly…";
    case "leave": return "Leave";
    case "present-in":
    case "present-out": return label.replace(/^(In|Out) /, "");
    case "summary": return label.replace(" more", "");
    default: return label;
  }
}

type DashboardDateCardProps = {
  cell: CalendarCell;
  mobileLimit: number | null;
  isSelected: boolean;
  onClick: (dateKey: string, inCurrentMonth: boolean) => void;
};

export function DashboardDateCard({
  cell,
  mobileLimit,
  isSelected,
  onClick,
}: DashboardDateCardProps) {
  const limit = mobileLimit ?? (cell.badges.length > 3 ? 2 : 3);
  const hidden = cell.badges.length - limit;
  const visible = cell.badges.slice(0, limit);
  if (hidden > 0) visible.push({ label: `+${hidden} more`, tone: "summary" });

  const isInteractive = true;
  const variantClass = !cell.inCurrentMonth
    ? "is-disabled"
    : isSelected
      ? "is-selected"
      : "is-default";

  function handleActivate() {
    onClick(cell.dateKey, cell.inCurrentMonth);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }

    event.preventDefault();
    handleActivate();
  }

  return (
    <div
      className={[
        "app-attendance-date-cell",
        variantClass,
        cell.planned ? "is-planned" : "",
        cell.hasWeeklyOff && cell.inCurrentMonth ? "is-rest-day" : "",
        cell.isToday ? "is-today" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      title={cell.hasWeeklyOff ? "Weekly off" : undefined}
      onClick={handleActivate}
      onKeyDown={handleKeyDown}
      role={isInteractive ? "button" : undefined}
      tabIndex={isInteractive ? 0 : -1}
      aria-pressed={cell.inCurrentMonth ? isSelected : undefined}
    >
      <div className="app-attendance-date-head">
        <span className="app-attendance-date-number">{cell.dayNumber}</span>
        {cell.inCurrentMonth && cell.duration && <small>{cell.duration}</small>}
        {cell.inCurrentMonth && cell.isToday ? (
          <span className="app-attendance-date-marker" aria-hidden="true" />
        ) : null}
      </div>

      {cell.inCurrentMonth ? (
        <>
          {cell.badges.length ? (
            <div className="app-attendance-date-details">
              {visible.map((badge, index) => (
                <span
                  key={`${cell.dateKey}-${badge.tone}-${badge.label}-${index}`}
                  className={`app-attendance-date-detail is-${badge.tone}`}
                  title={cell.planned ? badge.label + " · planned" : badge.label}
                >
                  <span>{badge.label}{cell.planned && " · planned"}</span>
                  <span className="attendance-compact-label" aria-hidden="true">{compactLabel(badge)}</span>
                </span>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
