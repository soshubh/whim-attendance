import { NextRequest, NextResponse } from "next/server";

import { sessionClient } from "@/lib/session";

export async function GET(request: NextRequest) {
  const db = await sessionClient();
  await db.auth.signOut();
  const target = new URL("/get-access", request.url);
  const message = request.nextUrl.searchParams.get("message");

  if (message) {
    target.searchParams.set("message", message);
  }

  return NextResponse.redirect(target);
}
