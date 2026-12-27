import { memo } from "react";

const monthName = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" });

export const YearCalendar = memo(function YearCalendar({
  year, today, weekdays, onMonth, onDate,
}: {
  year: number;
  today: string;
  weekdays: string[];
  onMonth: (month: string) => void;
  onDate: (date: string) => void;
}) {
  return (
    <section className="attendance-year" aria-label={`Calendar for ${year}`}>
      {Array.from({ length: 12 }, (_, index) => {
        const first = new Date(Date.UTC(year, index, 1));
        const month = first.toISOString().slice(0, 7);
        const name = monthName.format(first);
        const count = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
        return (
          <section className="attendance-year-month" key={month} aria-label={name}>
            <button type="button" className="attendance-year-title"
              aria-label={`Open ${name} ${year}`} onClick={() => onMonth(month)}>
              {name}
            </button>
            {weekdays.map(label => <span aria-hidden="true" key={label}>{label[0]}</span>)}
            {Array.from({ length: count }, (_, offset) => {
              const day = offset + 1;
              const key = `${month}-${String(day).padStart(2, "0")}`;
              return (
                <button type="button" key={key}
                  style={offset === 0 ? { gridColumnStart: first.getUTCDay() + 1 } : undefined}
                  aria-current={key === today ? "date" : undefined}
                  aria-label={`${day} ${name} ${year}`}
                  onClick={() => onDate(key)}>
                  {day}
                </button>
              );
            })}
          </section>
        );
      })}
    </section>
  );
});
