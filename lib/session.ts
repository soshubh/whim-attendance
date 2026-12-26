import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { database, atomic, findRecords, saveRecord } from "./rushdb";

export type User = { id: string; email: string };
const cookieName = "whim_session";
export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production",
};
function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function startSession(email: string) {
  const now = new Date().toISOString();
  const id = digest("whim-account:" + email);
  const allowed = await atomic(async (tx) => {
    const profiles = await findRecords("Whim_profiles", { id }, tx);
    const profile = profiles[0];
    if (profiles.length > 1 || profile?.values.is_deactivated) return false;
    await saveRecord(
      "Whim_profiles",
      {
        id,
        email,
        last_sign_in_at: now,
        created_at: profile?.values.created_at ?? now,
        role:
          profile?.values.role ??
          (process.env.WHIM_ADMIN_EMAIL?.trim().toLowerCase() === email
            ? "admin"
            : "user"),
        is_deactivated: false,
        onboarding_completed: profile?.values.onboarding_completed ?? false,
      },
      tx,
      profile,
    );
    return true;
  });
  if (!allowed) return false;
  const token = randomBytes(32).toString("hex");
  const maxAge = 60 * 60 * 24 * 14;
  await saveRecord("Whim_session", {
    digest: digest(token),
    user_id: id,
    expires: Date.now() + maxAge * 1000,
  });
  (await cookies()).set(cookieName, token, { ...cookieOptions, maxAge });
  return true;
}

export async function sessionClient() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  async function getUser() {
    if (!token) return { data: { user: null } };
    const sessions = await findRecords("Whim_session", {
      digest: digest(token),
    });
    const session = sessions[0]?.values;
    if (
      sessions.length !== 1 ||
      typeof session.user_id !== "string" ||
      typeof session.expires !== "number" ||
      session.expires <= Date.now()
    )
      return { data: { user: null } };
    const { data: user } = await database()
      .from("profiles")
      .select("id,email")
      .eq("id", session.user_id)
      .eq("is_deactivated", false)
      .maybeSingle<User>();
    return { data: { user } };
  }
  async function signOut() {
    jar.delete(cookieName);
    if (token)
      await database().from("session").delete().eq("digest", digest(token));
  }
  return { ...database(), auth: { getUser, signOut } };
}
