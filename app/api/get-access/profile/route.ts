import { NextResponse } from "next/server";

import { database } from "@/lib/rushdb";
import { sessionClient } from "@/lib/session";

export async function POST(request: Request) {
  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { fullName?: string } | null;
  const fullName = body?.fullName?.trim() ?? "";

  if (!fullName) {
    return NextResponse.json({ error: "Full name is required." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const admin = database();

  const { error } = await admin.from("profiles").upsert(
    {
      id: user.id,
      full_name: fullName,
      updated_at: now,
    },
    { onConflict: "id" },
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
