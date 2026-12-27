import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

function load(path, modules = {}) {
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const exports = {};
  new Function("exports", "require", outputText)(exports, name => modules[name]);
  return exports;
}

const time = load("lib/attendance-time.ts");
const { averageDay, workday, durationLabel } = load("app/(product)/dashboard/workday.ts", {
  "@/lib/attendance-time": time,
});
const row = (event_type, at) => ({ event_type, event_time: "2026-12-27T" + at });
const now = time.attendanceInstant("2026-12-27T20:51:00").getTime();

test("live workday uses India time and ignores duplicate arrivals and future departures", () => {
  const result = workday([row("IN", "09:12"), row("OUT", "22:00"),
    row("IN", "03:30:00Z"), row("WFH", "00:00")], now, true);
  assert.equal(durationLabel(result.total), "11h 51m");
  assert.equal(result.sessions.length, 1);
});

test("breaks and unpaired punches contribute no extra time", () => {
  const logs = [row("OUT", "08:00"), row("OUT", "12:00"), row("IN", "09:00"),
    row("IN", "13:00"), row("OUT", "17:30"), row("IN", "18:00")];
  assert.equal(durationLabel(workday(logs, now, false).total), "7h 30m");
  assert.equal(durationLabel(workday(logs, now, true).total), "10h 21m");
  assert.equal(workday([], now, true).total, 0);
});

test("localhost samples cover November through January with isolated 9–5 shifts", () => {
  const { sampleAttendance } = load("app/(product)/dashboard/sample-attendance.ts");
  const off = key => new Date(key).getUTCDay() === 6;
  const rows = sampleAttendance(off, "2026-12-27");
  assert.deepEqual(rows, sampleAttendance(off, "2026-12-27"));
  assert.deepEqual([...new Set(rows.map(row => row.event_time.slice(0, 7)))], ["2026-11", "2026-12", "2027-01"]);
  assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
  assert.ok(rows.every(row => row.id < 0));
  for (const month of ["2026-11", "2026-12", "2027-01"]) {
    const records = rows.filter(row => row.event_time.startsWith(month));
    assert.deepEqual([...new Set(records.map(row => row.event_type))].sort(), ["IN", "LEAVE", "OUT", "WFH"]);
    for (const date of new Set(records.map(row => row.event_time.slice(0, 10)))) {
      assert.ok(["2026-12-26", "2026-12-27"].includes(date) || (!off(date) && new Date(date).getUTCDay() !== 0));
      const events = records.filter(row => row.event_time.startsWith(date));
      if (events[0].event_type === "IN") {
        assert.equal(events[0].event_time, date + "T09:00:00");
        assert.equal(events[1].event_time, date + "T17:00:00");
        assert.equal(durationLabel(workday(events, Infinity, false).total), "8h 0m");
      } else assert.equal(events.length, 1);
    }
  }
});

test("preview includes the December weekend and today even on scheduled days off", () => {
  const { sampleAttendance } = load("app/(product)/dashboard/sample-attendance.ts");
  const rows = sampleAttendance(() => true, "2027-01-03");
  for (const date of ["2026-12-26", "2026-12-27", "2027-01-03"]) {
    const events = rows.filter(row => row.event_time.startsWith(date));
    assert.deepEqual(events.map(row => row.event_type), ["IN", "OUT"]);
    assert.equal(durationLabel(workday(events, Infinity, true).total), "8h 0m");
  }
});

test("average guide counts completed days once and skips open shifts and other months", () => {
  const logs = [row("IN", "09:30")];
  assert.equal(averageDay(logs, "2026-12-27", now), null);
  for (const date of ["2026-11-30", "2026-12-25", "2026-12-26"]) {
    const hour = date.endsWith("25") ? 8 : 10;
    for (const [type, h] of [["IN", hour], ["OUT", 12], ["IN", 13], ["OUT", hour + 8]]) {
      logs.push({ event_type: type, event_time: date + "T" + String(h).padStart(2, "0") + ":00" });
    }
  }
  assert.deepEqual(averageDay(logs, "2026-12-27", now), { start: 9 * 3600000, end: 17 * 3600000 });
});
