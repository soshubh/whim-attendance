import { NextResponse } from "next/server";

import { database } from "@/lib/rushdb";
import { sessionClient } from "@/lib/session";

export async function POST() {
  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = database();
  const { error } = await admin.from("profiles").upsert(
    {
      id: user.id,
      onboarding_completed: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
