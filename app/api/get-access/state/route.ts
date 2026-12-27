import { NextResponse } from "next/server";

import { isAdminProfile } from "@/lib/admin-access";
import {
  isOnboardingComplete,
  type ProfileRecord,
  getShortcutForUser,
  ensureShortcutTokenForUser,
} from "@/lib/auth";
import { sessionClient } from "@/lib/session";

export async function GET(request: Request) {
  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }


  const [{ data: profile }, shortcutToken] = await Promise.all([
    db
      .from("profiles")
      .select("id, full_name, onboarding_completed, role, is_deactivated")
      .eq("id", user.id)
      .maybeSingle<ProfileRecord>(),
    getShortcutForUser(user.id),
  ]);

  if (profile?.is_deactivated) {
    return NextResponse.json(
      { error: "Your account has been disabled from the admin side." },
      { status: 403 },
    );
  }

  if (isAdminProfile(profile)) {
    return NextResponse.json({ next: "admin" });
  }

  if (!profile?.full_name?.trim()) {
    return NextResponse.json({ next: "name" });
  }

  if (request.headers.get("X-WHIM-Client") === "android") {
    const shortcut = shortcutToken ?? await ensureShortcutTokenForUser(user.id);
    return NextResponse.json(
      {
        next: profile.onboarding_completed ? "dashboard" : "setup",
        fullName: profile.full_name,
        automationToken: shortcut.is_active ? shortcut.token : null,
      },
      { headers: { "Cache-Control": "private, no-store", Vary: "Cookie, X-WHIM-Client" } },
    );
  }

  return NextResponse.json({
    next: isOnboardingComplete({ profile, shortcutToken }) ? "dashboard" : "setup",
  });
}
