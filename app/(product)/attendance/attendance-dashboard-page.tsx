import { isAndroidClient } from "@/lib/attendance-platform";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { GridBackground } from "@/app/components/grid-background";
import { getAttendanceSettingsForUser } from "@/lib/attendance-settings";
import { getAttendanceHandle } from "@/lib/attendance-handle";
import { isAdminProfile } from "@/lib/admin-access";
import {
  isOnboardingComplete,
  getShortcutForUser,
  requireAuthenticatedContext,
} from "@/lib/auth";
import { getEnv } from "@/lib/env";
import { AttendanceDashboard, type DashboardAttendanceLog } from "../dashboard/attendance-dashboard";

const INITIAL_MONTH_WINDOW = {
  before: 6,
  after: 6,
};

function getMonthWindowRange(date: Date, before: number, after: number) {
  return {
    start: new Date(date.getFullYear(), date.getMonth() - before, 1).toISOString(),
    end: new Date(date.getFullYear(), date.getMonth() + after + 1, 1).toISOString(),
  };
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function getDateKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function getMonthKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export async function AttendanceDashboardPage({ expectedHandle }: { expectedHandle?: string }) {
  const { db, user, profile } = await requireAuthenticatedContext();

  if (isAdminProfile(profile)) {
    redirect("/admin");
  }

  const handle = getAttendanceHandle({
    email: user.email ?? null,
    fullName: profile?.full_name ?? null,
    userId: user.id,
  });

  if (expectedHandle && expectedHandle !== handle) {
    redirect(`/attendance/${handle}`);
  }

  const android = isAndroidClient((await headers()).get("user-agent"));
  const now = new Date();
  const { start, end } = getMonthWindowRange(
    now,
    INITIAL_MONTH_WINDOW.before,
    INITIAL_MONTH_WINDOW.after,
  );

  const [shortcutToken, { data: monthlyLogs }, settings] =
    await Promise.all([
      android ? null : getShortcutForUser(user.id),
      db
        .from("attendance_logs")
        .select("id, event_type, event_time, leave_category, event_label")
        .eq("user_id", user.id)
        .gte("event_time", start)
        .lt("event_time", end)
        .order("event_time", { ascending: true })
        .returns<DashboardAttendanceLog[]>(),
      getAttendanceSettingsForUser(user.id),
    ]);

  if (
    !android && !isOnboardingComplete({
      profile,
      shortcutToken,
    })
  ) {
    redirect("/setup");
  }

  const initialMonthKey = getMonthKey(now);
  const initialMonthCache: Record<string, DashboardAttendanceLog[]> = {};
  const shortcutTokenValue = shortcutToken?.token ?? "";
  const arrivalUrl = android ? "" : `${getEnv().appUrl}/i/${shortcutTokenValue}`;
  const leaveUrl = android ? "" : `${getEnv().appUrl}/o/${shortcutTokenValue}`;

  for (let offset = -INITIAL_MONTH_WINDOW.before; offset <= INITIAL_MONTH_WINDOW.after; offset += 1) {
    const targetDate = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    initialMonthCache[getMonthKey(targetDate)] = [];
  }

  for (const log of monthlyLogs ?? []) {
    const logMonthKey = log.event_time.slice(0, 7);
    const bucket = initialMonthCache[logMonthKey] ?? [];
    bucket.push(log);
    initialMonthCache[logMonthKey] = bucket;
  }

  return (
    <div className="product-surface">
      <GridBackground />
      <main className="app-shell app-dashboard-shell">
        <AttendanceDashboard
          initialLogs={initialMonthCache[initialMonthKey] ?? []}
          initialMonthCache={initialMonthCache}
          initialMonthKey={initialMonthKey}
          todayKey={getDateKey(now)}
          userId={user.id}
          fullName={profile?.full_name ?? null}
          email={user.email ?? null}
          initialSettings={settings}
          arrivalUrl={arrivalUrl}
          leaveUrl={leaveUrl}
        />
      </main>
    </div>
  );
}
