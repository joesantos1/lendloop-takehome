import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";

/**
 * Outbound automation: Convex -> n8n webhook.
 *
 * The payload is deliberately minimal (ids, tool name, dates, status).
 * No email addresses or other contact details leave Convex; n8n resolves
 * recipients from its own credentialed sources in a real deployment, or
 * logs a mock notification in this take-home.
 *
 * Payloads are HMAC-SHA256 signed with AUTOMATION_SHARED_SECRET
 * (Convex environment variable). The n8n workflow verifies the signature
 * before acting. Failures are recorded as automation events instead of
 * failing silently, and the scheduled action retries with backoff.
 */

async function sign(secret: string, timestamp: string, body: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestamp}.${body}`),
  );
  return [...new Uint8Array(signature)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export const recordEvent = internalMutation({
  args: {
    requestId: v.id("requests"),
    type: v.string(),
    idempotencyKey: v.string(),
    detail: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();
    if (existing) return { deduplicated: true };
    await ctx.db.insert("automationEvents", args);
    await ctx.db.patch(args.requestId, {
      lastAutomationEvent: args.detail,
      lastAutomationAt: Date.now(),
    });
    return { deduplicated: false };
  },
});

export const notifyRequestChange = internalAction({
  args: {
    requestId: v.id("requests"),
    event: v.string(), // created | approved | declined | returned
    toolName: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    notifyUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const webhookUrl = process.env.N8N_WEBHOOK_URL;
    const secret = process.env.AUTOMATION_SHARED_SECRET;
    const idempotencyKey = `${args.requestId}:${args.event}`;

    if (!webhookUrl || !secret) {
      // Local/demo mode: record a mock notification so the activity feed
      // still shows what would have been sent, and say so honestly.
      await ctx.runMutation(internal.automation.recordEvent, {
        requestId: args.requestId,
        type: "notification-mock",
        idempotencyKey,
        detail: `Mock notification (${args.event}) — n8n not configured`,
      });
      return;
    }

    const body = JSON.stringify({
      event: args.event,
      requestId: args.requestId,
      toolName: args.toolName,
      startDate: args.startDate,
      endDate: args.endDate,
      notifyUserId: args.notifyUserId,
      idempotencyKey,
    });

    let lastError = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const timestamp = String(Math.floor(Date.now() / 1000));
        const response = await fetch(webhookUrl, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-lendloop-timestamp": timestamp,
            "x-lendloop-signature": await sign(secret, timestamp, body),
          },
          body,
        });
        if (response.ok) {
          await ctx.runMutation(internal.automation.recordEvent, {
            requestId: args.requestId,
            type: "notification-sent",
            idempotencyKey,
            detail: `Notification sent (${args.event})`,
          });
          return;
        }
        lastError = `n8n responded ${response.status}`;
      } catch (error) {
        lastError = error instanceof Error ? error.message : "network error";
      }
      // Small backoff between retries; n8n dedupes on idempotencyKey.
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }

    await ctx.runMutation(internal.automation.recordEvent, {
      requestId: args.requestId,
      type: "notification-failed",
      idempotencyKey: `${idempotencyKey}:failed`,
      detail: `Notification failed (${args.event}): ${lastError}`,
    });
  },
});

/** Overdue approved loans, for the daily n8n reminder workflow. */
export const overdueLoans = internalQuery({
  args: { today: v.string() },
  handler: async (ctx, args) => {
    const approved = await ctx.db
      .query("requests")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();
    const overdue = approved.filter((request) => request.endDate < args.today);
    return await Promise.all(
      overdue.map(async (request) => {
        const tool = await ctx.db.get(request.toolId);
        return {
          requestId: request._id,
          toolName: tool?.name ?? "tool",
          borrowerId: request.borrowerId,
          endDate: request.endDate,
          // One reminder per loan per day, however often n8n retries.
          idempotencyKey: `${request._id}:overdue-reminder:${args.today}`,
        };
      }),
    );
  },
});
