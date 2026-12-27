import { attendanceDateKey, attendanceMonthStart } from "@/lib/attendance-time";
import { SetupAutomationGuide } from "@/app/(product)/setup/setup-automation-guide";
import { isAndroidClient } from "@/lib/attendance-platform";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { Playground } from "@/app/(marketing)/playground";
import { getAttendanceSnapshot } from "@/lib/attendance-settings";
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

export async function AttendanceDashboardPage({ expectedHandle }: { expectedHandle?: string }) {
  const { user, profile } = await requireAuthenticatedContext();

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
  const todayKey = attendanceDateKey(new Date().toISOString());
  const initialMonthKey = todayKey.slice(0, 7);
  const start = attendanceMonthStart(initialMonthKey, -INITIAL_MONTH_WINDOW.before);
  const end = attendanceMonthStart(initialMonthKey, INITIAL_MONTH_WINDOW.after + 1);

  const [shortcutToken, { logs, settings }] = await Promise.all([
    android ? null : getShortcutForUser(user.id),
    getAttendanceSnapshot(user.id),
  ]);
  const monthlyLogs = logs.filter(({ event_time }) => event_time >= start && event_time < end);

  if (
    !android && !isOnboardingComplete({
      profile,
      shortcutToken,
    })
  ) {
    redirect("/setup");
  }

  const initialMonthCache: Record<string, DashboardAttendanceLog[]> = {};
  const shortcutTokenValue = shortcutToken?.token ?? "";
  const arrivalUrl = android ? "" : `${getEnv().appUrl}/i/${shortcutTokenValue}`;
  const leaveUrl = android ? "" : `${getEnv().appUrl}/o/${shortcutTokenValue}`;

  for (let offset = -INITIAL_MONTH_WINDOW.before; offset <= INITIAL_MONTH_WINDOW.after; offset += 1) {
    const first = attendanceMonthStart(initialMonthKey, offset);
    initialMonthCache[attendanceDateKey(first).slice(0, 7)] = [];
  }

  for (const log of monthlyLogs) {
    const logMonthKey = attendanceDateKey(log.event_time).slice(0, 7);
    const bucket = initialMonthCache[logMonthKey] ?? [];
    bucket.push(log);
    initialMonthCache[logMonthKey] = bucket;
  }

  return (
    <Playground
      workspace="attendance"
      setupDrawer={arrivalUrl ? (
        <SetupAutomationGuide arrivalUrl={arrivalUrl} leaveUrl={leaveUrl} />
      ) : null}
    >
      <main className="app-shell app-dashboard-shell">
        <AttendanceDashboard
          initialLogs={initialMonthCache[initialMonthKey] ?? []}
          initialMonthCache={initialMonthCache}
          initialMonthKey={initialMonthKey}
          todayKey={todayKey}
          userId={user.id}
          fullName={profile?.full_name ?? null}
          email={user.email ?? null}
          initialSettings={settings}
        />
      </main>
    </Playground>
  );
}
