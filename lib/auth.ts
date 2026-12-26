import { redirect } from "next/navigation";

import { database } from "@/lib/rushdb";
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

export function generateShortcutToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(SHORTCUT_TOKEN_LENGTH));

  return Array.from(bytes, (byte) =>
    SHORTCUT_TOKEN_ALPHABET[byte % SHORTCUT_TOKEN_ALPHABET.length] ?? "0",
  ).join("");
}

function isShortShortcutToken(token: string) {
  return token.length === SHORTCUT_TOKEN_LENGTH && /^[A-Za-z0-9]+$/.test(token);
}

export async function ensureShortcutTokenForUser(userId: string) {
  const admin = database();

  const { data: existingToken, error: existingTokenError } = await admin
    .from("shortcut_tokens")
    .select("token, is_active")
    .eq("user_id", userId)
    .maybeSingle<ShortcutTokenRecord>();

  if (existingTokenError) {
    throw existingTokenError;
  }

  if (existingToken && isShortShortcutToken(existingToken.token)) {
    return existingToken;
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const token = generateShortcutToken();
    const tokenPayload = {
      user_id: userId,
      token,
      is_active: existingToken?.is_active ?? true,
    };

    if (existingToken) {
      const { data: updatedToken, error: updatedTokenError } = await admin
        .from("shortcut_tokens")
        .update({
          token,
          is_active: existingToken.is_active,
        })
        .eq("user_id", userId)
        .select("token, is_active")
        .single<ShortcutTokenRecord>();

      if (!updatedTokenError) {
        return updatedToken;
      }

      if ((updatedTokenError as { code?: string }).code === "23505") {
        continue;
      }

      throw updatedTokenError;
    }

    const { data: createdToken, error: createdTokenError } = await admin
      .from("shortcut_tokens")
      .insert(tokenPayload)
      .select("token, is_active")
      .single<ShortcutTokenRecord>();

    if (!createdTokenError) {
      return createdToken;
    }

    if ((createdTokenError as { code?: string }).code === "23505") {
      continue;
    }

    throw createdTokenError;
  }

  throw new Error("Could not generate a unique shortcut token.");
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
