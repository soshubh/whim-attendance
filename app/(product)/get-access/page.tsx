import { redirect } from "next/navigation";

import { sessionClient } from "@/lib/session";
import { AuthClientOnly } from "../components/auth-client-only";

import { GetAccessForm } from "./get-access-form";

export default async function GetAccessPage({
  searchParams,
}: {
  searchParams?: Promise<{ message?: string }>;
}) {
  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();

  if (user) redirect("/attendance");

  const resolvedSearchParams = await searchParams;
  const message = resolvedSearchParams?.message?.trim() ?? "";

  return (
    <AuthClientOnly>
      <GetAccessForm initialMessage={message} />
    </AuthClientOnly>
  );
}
