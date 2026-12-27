import {
  createHmac,
  timingSafeEqual,
  randomBytes,
  randomInt,
} from "node:crypto";
import { cookies } from "next/headers";
import { atomic, findRecords, saveRecord } from "@/lib/rushdb";
import { startSession, cookieOptions } from "@/lib/session";

const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
const invalid = () =>
  fail("Invalid or expired code. Request a new code if needed.");
const cookie = "whim_challenge";

export async function POST(request: Request) {
  if (
    !request.headers.get("content-type")?.startsWith("application/json") ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return fail("Invalid request", 403);
  const input = await request.json().catch(() => null);
  const email =
    typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  if (
    email.length > 254 ||
    !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)
  )
    return fail("Enter a valid email.");
  const key = process.env.RESEND_API_KEY;
  const secret = process.env.WHIM_AUTH_SECRET;
  if (!key || !process.env.RUSHDB_API_KEY || !secret || secret.length < 32)
    return fail(
      "Sign-in needs RushDB, Resend and WHIM_AUTH_SECRET configured.",
      503,
    );
  const mac = (value: string) =>
    createHmac("sha256", secret).update(value).digest("hex");
  const owner = mac(email);
  const now = Date.now();
  const jar = await cookies();
  try {
    if (input.token !== undefined) {
      const challenge = jar.get(cookie)?.value;
      if (
        !challenge ||
        typeof input.token !== "string" ||
        !/^\d{6}$/.test(input.token)
      )
        return invalid();
      const proof = Buffer.from(mac(challenge + ":" + input.token), "hex");
      const accepted = await atomic(async (tx) => {
        const rows = await findRecords("Whim_code", { owner, challenge }, tx);
        const row = rows[0]?.values;
        if (
          rows.length !== 1 ||
          typeof row.expires !== "number" ||
          row.expires <= Date.now() ||
          typeof row.attempts !== "number" ||
          row.attempts >= 5 ||
          typeof row.proof !== "string"
        )
          return false;
        const expected = Buffer.from(row.proof, "hex");
        const valid =
          expected.length === proof.length && timingSafeEqual(expected, proof);
        await saveRecord(
          "Whim_code",
          valid ? { expires: 0, proof: null } : { attempts: row.attempts + 1 },
          tx,
          rows[0],
        );
        return valid;
      });
      if (!accepted) return invalid();
      jar.delete(cookie);
      if (!(await startSession(email))) return fail("Account disabled.", 403);
      return Response.json({ ok: true });
    }
    const code = String(randomInt(1000000)).padStart(6, "0");
    const challenge = randomBytes(24).toString("hex");
    const retrySeconds = await atomic(async (tx) => {
      const rows = await findRecords("Whim_code", { owner }, tx);
      if (rows.length > 1) throw new Error("Duplicate challenge records");
      const remaining = Number(rows[0]?.values.sent ?? 0) + 30000 - now;
      if (remaining > 0) return Math.ceil(remaining / 1000);
      await saveRecord(
        "Whim_code",
        {
          owner,
          challenge,
          sent: now,
          attempts: 0,
          expires: now + 600000,
          proof: mac(challenge + ":" + code),
        },
        tx,
        rows[0],
      );
      return 0;
    });
    if (retrySeconds) return Response.json(
      { error: `Please wait ${retrySeconds} seconds before requesting another code.` },
      { status: 429, headers: { "Retry-After": String(retrySeconds) } },
    );
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || "onboarding@resend.dev",
        to: [email],
        subject: "Your WHIM Attendance sign-in code",
        text:
          "Your WHIM code is " +
          code +
          ". It expires in 10 minutes. Never share this code.",
      }),
    });
    if (!response.ok) {
      if (
        response.status === 403 &&
        process.env.NODE_ENV === "development" &&
        (!process.env.RESEND_FROM || process.env.RESEND_FROM.endsWith("@resend.dev"))
      ) {
        return fail(
          "Use the email address on your Resend account for testing, or configure a verified sender domain.",
          502,
        );
      }
      return fail(
        "Resend rejected the email. Check the sender domain and recipient.",
        502,
      );
    }
    jar.set(cookie, challenge, { ...cookieOptions, maxAge: 600 });
    return Response.json({ ok: true });
  } catch (error) {
    console.error(
      "Sign-in failed",
      error instanceof Error ? error.name : "Unknown error",
    );
    return fail(
      "Sign-in is temporarily unavailable. Please try again later.",
      503,
    );
  }
}
