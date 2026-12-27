import { design, parseAppearance } from "@/lib/design";
import { atomic, findRecords, saveRecord } from "@/lib/rushdb";
import { sessionClient } from "@/lib/session";

const label = "Whim_appearance";
const reply = (body: unknown, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
});

export async function GET() {
  const { data: { user } } = await (await sessionClient()).auth.getUser();
  if (!user) return reply({ error: "Sign in required" }, 401);
  const [row] = await findRecords(label, { user_id: user.id });
  return reply({
    userId: user.id, design,
    updatedAt: Number(row?.values.revision ?? 0),
    appearance: row ? parseAppearance(JSON.parse(String(row.values.preferences))) : null,
  });
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json") ||
      request.headers.get("sec-fetch-site") === "cross-site") return reply({}, 403);
  const { data: { user } } = await (await sessionClient()).auth.getUser();
  if (!user) return reply({ error: "Sign in required" }, 401);
  const input = await request.json().catch(() => null);
  const appearance = parseAppearance(input?.appearance);
  if (!appearance) return reply({ error: "Invalid appearance" }, 400);
  if (input.userId !== user.id) return reply({ error: "Reload your account" }, 409);
  const updatedAt = await atomic(async tx => {
    const [row] = await findRecords(label, { user_id: user.id }, tx);
    const previous = Number(row?.values.revision ?? 0);
    if (previous !== input.updatedAt) return null;
    const revision = Math.max(Date.now(), previous + 1);
    await saveRecord(label, { user_id: user.id, preferences: JSON.stringify(appearance), revision }, tx, row);
    return revision;
  });
  return updatedAt ? reply({ updatedAt }) : reply({ error: "Reload your appearance" }, 409);
}
