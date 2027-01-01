import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";

/**
 * Inbound automation: n8n -> Convex HTTP endpoints.
 *
 * Both endpoints require an HMAC-SHA256 signature over
 * `${timestamp}.${body}` in x-lendloop-signature, with the timestamp in
 * x-lendloop-timestamp (5-minute window). The shared secret lives only in
 * the Convex environment and n8n credentials — never in code or in the
 * exported workflow JSON.
 */

async function verify(
  request: Request,
  body: string,
): Promise<boolean> {
  const secret = process.env.AUTOMATION_SHARED_SECRET;
  const timestamp = request.headers.get("x-lendloop-timestamp");
  const signature = request.headers.get("x-lendloop-signature");
  if (!secret || !timestamp || !signature) return false;
  const sentAt = Number(timestamp);
  if (!Number.isFinite(sentAt)) return false;
  if (Math.abs(Date.now() / 1000 - sentAt) > 300) return false;
  if (!/^[0-9a-fA-F]+$/.test(signature) || signature.length % 2 !== 0)
    return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const bytes = new Uint8Array(signature.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(signature.slice(i * 2, i * 2 + 2), 16);
  }
  return crypto.subtle.verify(
    "HMAC",
    key,
    bytes.buffer as ArrayBuffer,
    new TextEncoder().encode(`${timestamp}.${body}`),
  );
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const http = httpRouter();

// Daily overdue-reminder workflow: fetch overdue loans (minimal fields).
http.route({
  path: "/automation/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    if (!(await verify(request, ""))) return json({ error: "unauthorized" }, 401);
    const today = new Date().toISOString().slice(0, 10);
    const loans = await ctx.runQuery(internal.automation.overdueLoans, { today });
    return json({ today, loans });
  }),
});

// Reminder write-back. Idempotent: the same idempotencyKey is stored once,
// so n8n retries never duplicate reminders or audit rows.
http.route({
  path: "/automation/reminder-sent",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.text();
    if (!(await verify(request, body))) return json({ error: "unauthorized" }, 401);
    let parsed: { requestId?: string; idempotencyKey?: string };
    try {
      parsed = JSON.parse(body);
    } catch {
      return json({ error: "invalid json" }, 400);
    }
    if (!parsed.requestId || !parsed.idempotencyKey)
      return json({ error: "requestId and idempotencyKey are required" }, 400);
    const result = await ctx.runMutation(internal.automation.recordEvent, {
      // Convex validates the id shape at runtime.
      requestId: parsed.requestId as never,
      type: "overdue-reminder",
      idempotencyKey: parsed.idempotencyKey,
      detail: "Overdue reminder sent",
    });
    return json({ ok: true, ...result });
  }),
});

export default http;
