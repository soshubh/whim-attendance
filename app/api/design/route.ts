import { createHash } from "node:crypto";
import { design, validDesign } from "@/lib/design";

const body = JSON.stringify(design);
const etag = '"' + createHash("sha256").update(body).digest("hex") + '"';

export function GET(request: Request) {
  if (!validDesign(design)) return new Response(null, { status: 503 });
  const headers = {
    "Cache-Control": "public, max-age=0, must-revalidate",
    "Vercel-CDN-Cache-Control": "public, s-maxage=10",
    ETag: etag,
  };
  if (request.headers.get("if-none-match") === etag)
    return new Response(null, { status: 304, headers });
  return new Response(body, { headers: { ...headers, "Content-Type": "application/json" } });
}
