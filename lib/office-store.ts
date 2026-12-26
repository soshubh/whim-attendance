export const TABLES = {
  logs: "office_logs",
  daySettings: "office_day_settings",
} as const;

export const COLUMNS = {
  eventTime: "event_time",
  eventType: "event_type",
  eventLabel: "event_label",
  leaveCategory: "leave_category",
} as const;

import { database } from "./rushdb";

export async function officeRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const [table, query] = path.split("?");
  const q = database()
    .from(table)
    .select(
      table === TABLES.logs
        ? "id,event_time,event_type,event_label,leave_category"
        : "id,weekday,setting_type",
    );
  for (const [k, v] of new URLSearchParams(query)) {
    if (k === "order")
      q.order(v.split(".")[0], { ascending: v.endsWith(".asc") });
    else if (k === "limit") q.limit(Number(v));
    else if (v.startsWith("eq."))
      q.eq(k, ["id", "weekday"].includes(k) ? Number(v.slice(3)) : v.slice(3));
    else throw new Error("Invalid filter");
  }
  if (init.method === "DELETE") q.delete();
  if (init.method === "PATCH") q.update(JSON.parse(String(init.body)));
  if (init.method === "POST") q.insert(JSON.parse(String(init.body)));
  return (await q).data as T;
}
