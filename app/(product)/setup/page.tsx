import { redirect } from "next/navigation";
import { isAndroidClient } from "@/lib/attendance-platform";
import { headers } from "next/headers";
import { Playground } from "@/app/(marketing)/playground";
import {
  ensureShortcutTokenForUser,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { getEnv } from "@/lib/env";

import { SetupSurface } from "./setup-surface";

export default async function SetupPage() {
  const user = await requireAuthenticatedUser();
  if (isAndroidClient((await headers()).get("user-agent"))) redirect("/attendance");
  const shortcutToken = await ensureShortcutTokenForUser(user.id);
  const shortcutTokenValue = shortcutToken?.token ?? "";
  const arrivalUrl = `${getEnv().appUrl}/i/${shortcutTokenValue}`;
  const leaveUrl = `${getEnv().appUrl}/o/${shortcutTokenValue}`;

  return (
    <Playground workspace>
      <main className="app-shell app-auth-shell">
        <SetupSurface arrivalUrl={arrivalUrl} leaveUrl={leaveUrl} />
      </main>
    </Playground>
  );
}
