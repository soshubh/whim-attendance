import { NextResponse } from "next/server";

import { getAttendanceSettingsForUser } from "@/lib/attendance-settings";
import { database } from "@/lib/rushdb";
import { sessionClient } from "@/lib/session";

type AttendanceLogRow = {
  id: number;
  event_type: "IN" | "OUT" | "LEAVE" | "WFH";
  event_time: string;
  leave_category: string | null;
  event_label: string | null;
};

type RecurringLeaveWeek = 1 | 2 | 3 | 4 | 5;

type RecurringLeaveRuleInput = {
  weekday: number;
  weeks: RecurringLeaveWeek[];
};

type SettingsBody = {
  recurringRules?: unknown[];
};

const AUTO_RECURRING_PREFIX = "AUTO_WEEKLY_OFF:RULE:";
const RANGE_MONTHS_BACK = 24;
const RANGE_MONTHS_FORWARD = 24;
function getRangeStart() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() - RANGE_MONTHS_BACK, 1);
}

function getRangeEnd(start: Date) {
  return new Date(start.getFullYear(), start.getMonth() + RANGE_MONTHS_BACK + RANGE_MONTHS_FORWARD + 1, 1);
}

function normalizeRecurringRules(value: unknown[]) {
  return value
    .filter((item): item is RecurringLeaveRuleInput => {
      if (!item || typeof item !== "object") return false;

      const record = item as Record<string, unknown>;
      const weekday = record.weekday;
      const weeks = record.weeks;

      if (
        typeof weekday !== "number" ||
        !Number.isInteger(weekday) ||
        weekday < 0 ||
        weekday > 6
      ) {
        return false;
      }

      if (!Array.isArray(weeks) || weeks.length === 0) {
        return false;
      }

      return weeks.every(
        (week) =>
          typeof week === "number" &&
          Number.isInteger(week) &&
          week >= 1 &&
          week <= 5,
      );
    })
    .map((item) => ({
      weekday: item.weekday,
      weeks: [...new Set(item.weeks)].sort((left, right) => left - right) as RecurringLeaveWeek[],
    }))
    .sort((left, right) => left.weekday - right.weekday)
    .filter(
      (rule, index, rules) =>
        index === rules.findIndex((candidate) => candidate.weekday === rule.weekday),
    );
}

function isRecurringLabel(label: string | null) {
  return Boolean(
    label &&
      (label.startsWith(AUTO_RECURRING_PREFIX) ||
        label.startsWith("AUTO_WEEKLY_OFF:WEEKDAY:") ||
        label === "AUTO_WEEKLY_OFF:ALT_SAT"),
  );
}

async function getAuthenticatedUserId() {
  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  return user?.id ?? null;
}

export async function GET() {
  const userId = await getAuthenticatedUserId();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    return NextResponse.json(await getAttendanceSettingsForUser(userId));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load settings.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const userId = await getAuthenticatedUserId();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as SettingsBody | null;

  if (!Array.isArray(body?.recurringRules)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const recurringRules = normalizeRecurringRules(body.recurringRules);
  const admin = database();
  const rangeStart = getRangeStart();
  const rangeEnd = getRangeEnd(rangeStart);

  const { data: existingRows, error: existingRowsError } = await admin
    .from("attendance_logs")
    .select("id, event_type, event_time, leave_category, event_label")
    .eq("user_id", userId)
    .gte("event_time", rangeStart.toISOString())
    .lt("event_time", rangeEnd.toISOString())
    .order("event_time", { ascending: true })
    .returns<AttendanceLogRow[]>();

  if (existingRowsError) {
    return NextResponse.json({ error: existingRowsError.message }, { status: 500 });
  }

  const recurringLeaveRows =
    existingRows?.filter(
      (row) =>
        row.event_type === "LEAVE" &&
        row.leave_category === "Weekly Off" &&
        (isRecurringLabel(row.event_label) || !row.event_label),
    ) ?? [];
  if (recurringLeaveRows.length > 0) {
    const { error } = await admin
      .from("attendance_logs")
      .delete().eq("user_id", userId)
      .in(
        "id",
        recurringLeaveRows.map((row) => row.id),
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  const { error: officeSettingsError } = await admin.from("office_settings").upsert(
    {
      user_id: userId,
      weekly_off_rules: recurringRules,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );

  if (officeSettingsError) {
    return NextResponse.json({ error: officeSettingsError.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
