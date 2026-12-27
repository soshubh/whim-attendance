import { attendanceInstant, attendanceMonthStart } from "@/lib/attendance-time";
import { NextRequest, NextResponse } from "next/server";

import { assertAdminAccess } from "@/lib/admin-access";
import { COLUMNS, TABLES, officeRequest } from "@/lib/office-store";
import { sessionClient } from "@/lib/session";

export async function GET(request: NextRequest) {
  const monthKey = request.nextUrl.searchParams.get("month");

  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) {
    return NextResponse.json({ error: "Invalid month" }, { status: 400 });
  }

  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const start = attendanceMonthStart(monthKey);
  const end = attendanceMonthStart(monthKey, 1);

  const { data, error } = await db
    .from("attendance_logs")
    .select("id, event_type, event_time, leave_category, event_label")
    .eq("user_id", user.id)
    .gte("event_time", start)
    .lt("event_time", end)
    .order("event_time", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ logs: data ?? [] });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body.eventType !== "string" || typeof body.eventTime !== "string") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (!["IN", "OUT", "LEAVE", "WFH"].includes(body.eventType)) {
    return NextResponse.json({ error: "Invalid event type" }, { status: 400 });
  }

  const instant = attendanceInstant(body.eventTime);
  if (Number.isNaN(instant.getTime())) {
    return NextResponse.json({ error: "Invalid event time" }, { status: 400 });
  }

  try {
    const db = await sessionClient();
    const {
      data: { user },
    } = await db.auth.getUser();

    if (user) {
      const insertPayload = {
        user_id: user.id,
        event_type: body.eventType,
        event_time: instant.toISOString(),
        leave_category:
          body.eventType === "LEAVE" && typeof body.leaveCategory === "string"
            ? body.leaveCategory
            : null,
        event_label: typeof body.eventLabel === "string" && body.eventLabel.trim()
          ? body.eventLabel.trim()
          : null,
      };

      const { data, error } = await db
        .from("attendance_logs")
        .insert(insertPayload)
        .select("id, event_type, event_time, leave_category, event_label")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ log: data });
    }

    const unauthorized = await assertAdminAccess();
    if (unauthorized) return unauthorized;

    const inserted = await officeRequest(`${TABLES.logs}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        [COLUMNS.eventTime]: body.eventTime,
        [COLUMNS.eventType]: body.eventType,
        [COLUMNS.leaveCategory]:
          body.eventType === "LEAVE" && typeof body.leaveCategory === "string"
            ? body.leaveCategory
            : null,
        [COLUMNS.eventLabel]:
          typeof body.eventLabel === "string" && body.eventLabel.trim()
            ? body.eventLabel.trim()
            : null,
      }),
    });

    return NextResponse.json(inserted);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
