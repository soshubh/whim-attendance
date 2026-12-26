import { redirect } from "next/navigation";

import { atomic, findRecords, saveRecord } from "@/lib/rushdb";
import { sessionClient, type User } from "@/lib/session";

export type ProfileRecord = {
  id: string;
  full_name: string | null;
  onboarding_completed: boolean;
  role: "admin" | "user" | null;
  is_deactivated: boolean;
};

export type OfficeSettingsRecord = {
  office_name: string | null;
  office_address: string | null;
  office_lat: number;
  office_lng: number;
  radius_meters: number;
  timezone: string;
};

export type ShortcutTokenRecord = {
  token: string;
  is_active: boolean;
};

const SHORTCUT_TOKEN_ALPHABET =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const SHORTCUT_TOKEN_LENGTH = 24;
export const DEACTIVATED_ACCOUNT_MESSAGE = "Your account has been disabled from the admin side.";

export async function getAuthenticatedContext() {
  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) {
    return { db, user: null, profile: null };
  }


  const { data: profile } = await db
    .from("profiles")
    .select("id, full_name, onboarding_completed, role, is_deactivated")
    .eq("id", user.id)
    .maybeSingle<ProfileRecord>();

  if (profile?.is_deactivated) {
    redirect(`/logout?message=${encodeURIComponent(DEACTIVATED_ACCOUNT_MESSAGE)}`);
  }

  return {
    db,
    user,
    profile,
  };
}

export async function requireAuthenticatedContext() {
  const context = await getAuthenticatedContext();

  if (!context.user) {
    redirect("/get-access");
  }

  return context as {
    db: Awaited<ReturnType<typeof sessionClient>>;
    user: User;
    profile: ProfileRecord | null;
  };
}

export async function requireAuthenticatedUser() {
  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (!user) {
    redirect("/get-access");
  }

  return user;
}

function generateShortcutToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(SHORTCUT_TOKEN_LENGTH));

  return Array.from(bytes, (byte) =>
    SHORTCUT_TOKEN_ALPHABET[byte % SHORTCUT_TOKEN_ALPHABET.length] ?? "0",
  ).join("");
}

function isShortShortcutToken(token: string) {
  return token.length === SHORTCUT_TOKEN_LENGTH && /^[A-Za-z0-9]+$/.test(token);
}

const shortcutLabel = "Whim_shortcut_tokens";

function preferredShortcut(rows: Awaited<ReturnType<typeof findRecords>>) {
  // Concurrent setup requests may have issued several working links.
  return rows.sort((a, b) =>
    Number(b.values.is_active === true) - Number(a.values.is_active === true) ||
    String(a.values.created_at ?? "").localeCompare(String(b.values.created_at ?? "")) ||
    a.target.localeCompare(b.target)
  )[0];
}

function shortcutValue(row: ReturnType<typeof preferredShortcut> | undefined): ShortcutTokenRecord | null {
  if (!row || typeof row.values.token !== "string" || !isShortShortcutToken(row.values.token))
    return null;
  return { token: row.values.token, is_active: row.values.is_active === true };
}

export async function getShortcutForUser(userId: string) {
  const rows = await findRecords(shortcutLabel, { user_id: userId });
  return shortcutValue(preferredShortcut(rows));
}

export async function ensureShortcutTokenForUser(userId: string) {
  return atomic(async (tx) => {
    const rows = await findRecords(shortcutLabel, { user_id: userId }, tx);
    const row = preferredShortcut(rows);
    const existing = shortcutValue(row);
    if (existing) return existing;

    const shortcut = {
      token: generateShortcutToken(),
      is_active: row ? row.values.is_active === true : true,
    };
    await saveRecord(shortcutLabel, {
      id: row?.values.id ?? crypto.randomUUID(),
      created_at: row?.values.created_at ?? new Date().toISOString(),
      user_id: userId,
      ...shortcut,
    }, tx, row);
    return shortcut;
  });
}

export function isOnboardingComplete(params: {
  profile: ProfileRecord | null;
  shortcutToken: ShortcutTokenRecord | null;
}) {
  return Boolean(
    params.profile?.onboarding_completed &&
      params.shortcutToken,
  );
}
