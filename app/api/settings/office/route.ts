import { NextResponse } from "next/server";
import { sessionClient } from "@/lib/session";

const headers = { "Cache-Control": "private, no-store" };
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers });

async function officeSettings(request: Request) {
  const db = await sessionClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return reply({ error: "Unauthorized" }, 401);
  const settings = db.from("office_preferences");
  if (request.method === "GET") {
    const { data } = await settings.select("lat,lng,radius,enabled")
      .eq("user_id", user.id).maybeSingle();
    return reply({ office: data });
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply({ error: "Expected JSON" }, 415);
  const { lat, lng, radius, enabled } = (await request.json().catch(() => null)) ?? {};
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 ||
      !Number.isFinite(lng) || Math.abs(lng) > 180 ||
      ![100, 150, 200, 300, 500].includes(radius) || typeof enabled !== "boolean")
    return reply({ error: "Invalid office settings" }, 400);

  await settings.upsert({ user_id: user.id, lat, lng, radius, enabled }, { onConflict: "user_id" });
  return reply({ saved: true });
}

export { officeSettings as GET, officeSettings as PUT };
