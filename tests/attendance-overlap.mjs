import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

function load(path, modules) {
  const exports = {};
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  runInNewContext(outputText, { exports, require: name => modules[name] });
  return exports;
}

test("weekly rules preserve multiple leaves, notes, WFH and attendance on one date", async () => {
  const rows = [];
  let rules = [];
  const db = {
    auth: { getUser: async () => ({ data: { user: { id: "user" } } }) },
    from(table) {
      if (table === "office_settings") return {
        select() { return this; },
        eq() { return this; },
        maybeSingle: () => ({ data: { weekly_off_rules: rules } }),
        upsert(values) { rules = values.weekly_off_rules; return {}; },
      };
      assert.equal(table, "attendance_logs");
      return {
        insert(row) { rows.push(row); return this; },
        single: () => ({ data: rows.at(-1) }),
        select() { return this; },
        eq() { return this; },
        gte() { return this; },
        lt() { return this; },
        order() { return this; },
        returns: () => ({ data: rows }),
      };
    },
  };
  const modules = {
    "@/lib/attendance-time": load("lib/attendance-time.ts", {}),
    "next/server": { NextResponse: Response },
    "@/lib/session": { sessionClient: () => db },
    "@/lib/rushdb": { database: () => db },
  };
  modules["@/lib/attendance-settings"] = load("lib/attendance-settings.ts", modules);
  const records = load("app/api/attendance/route.ts", modules);
  const settings = load("app/api/settings/attendance/route.ts", modules);
  const date = "2026-12-27";
  for (const [eventType, leaveCategory, eventLabel] of [
    ["LEAVE", "Public Holidays", "Festival"],
    ["LEAVE", "Casual Leave", "Family"],
    ["WFH"], ["IN"], ["OUT"],
  ]) {
    const response = await records.POST({ json: async () => ({
      eventTime: date + "T00:00:00", eventType, leaveCategory, eventLabel,
    }) });
    assert.equal(response.status, 200);
  }
  const recurringRules = [{ weekday: 0, weeks: [4] }];
  const saved = await settings.POST({ json: async () => ({ recurringRules }) });
  assert.equal(saved.status, 200);
  const result = await (await settings.GET()).json();
  assert.deepEqual(result.recurringRules, recurringRules);
  assert.deepEqual(result.leaveDates, [
    { date, category: "Public Holidays", label: "Festival" },
    { date, category: "Casual Leave", label: "Family" },
  ]);
  assert.deepEqual(result.wfhDates, [{ date }]);
  assert.equal(rows.length, 5);
});

test("midnight leave and WFH keep the selected Indian date across UTC month boundaries", () => {
  const { attendanceInstant, attendanceDateKey, attendanceMonthStart } =
    load("lib/attendance-time.ts", {});
  for (const date of ["2026-12-22", "2027-01-01", "2028-03-01"]) {
    const stored = attendanceInstant(date + "T00:00:00").toISOString();
    assert.equal(attendanceDateKey(stored), date);
    const month = date.slice(0, 7);
    assert.ok(stored >= attendanceMonthStart(month));
    assert.ok(stored < attendanceMonthStart(month, 1));
  }
  assert.equal(attendanceMonthStart("2027-01"), "2026-12-31T18:30:00.000Z");
  assert.equal(attendanceDateKey("2026-12-21T18:30:00.000Z"), "2026-12-22");
});

test("activity filters retain overlapping days and sort without reordering the calendar", () => {
  const { activityDays } = load("app/(product)/dashboard/activity-days.ts", {});
  const days = [
    { dateKey: "2026-12-26", hasPresent: true, hasLeave: true, hasWfh: true,
      badges: [{ tone: "present-in" }, { tone: "leave" }, { tone: "wfh" }] },
    { dateKey: "2026-12-27", hasWeeklyOff: true, badges: [{ tone: "weekoff" }] },
    { dateKey: "2026-12-28", badges: [] },
  ];
  assert.deepEqual(activityDays(days, "All activity", "Newest first"), [days[1], days[0]]);
  assert.deepEqual(activityDays(days, "All activity", "Oldest first"), days.slice(0, 2));
  for (const filter of ["Check-in", "Present", "Leave", "Work from home"]) {
    assert.deepEqual(activityDays(days, filter, "Newest first"), [days[0]]);
  }
  assert.deepEqual(activityDays(days, "Check-out", "Newest first"), []);
  assert.deepEqual(activityDays(days, "Weekly off", "Newest first"), [days[1]]);
  assert.equal(days[0].dateKey, "2026-12-26");
});
