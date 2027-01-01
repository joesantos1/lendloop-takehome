import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import {
  assertValidDateRange,
  getToolOrThrow,
  rangesOverlap,
  requireAdmin,
  requireUser,
} from "./lib";

async function toView(ctx: QueryCtx | MutationCtx, request: Doc<"requests">) {
  const tool = await ctx.db.get(request.toolId);
  const borrower = await ctx.db.get(request.borrowerId);
  return {
    id: request._id,
    toolId: request.toolId,
    toolName: tool?.name ?? "Removed tool",
    borrowerId: request.borrowerId,
    borrowerName: borrower?.name ?? "Neighbor",
    ownerId: request.ownerId,
    startDate: request.startDate,
    endDate: request.endDate,
    status: request.status,
    lastAutomationEvent: request.lastAutomationEvent,
    lastAutomationAt: request.lastAutomationAt,
  };
}

export const create = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);
    assertValidDateRange(args.startDate, args.endDate);
    const tool = await getToolOrThrow(ctx, args.toolId);
    if (tool.ownerId === borrower._id)
      throw new ConvexError("You cannot borrow your own tool.");

    const approved = await ctx.db
      .query("requests")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .filter((q) => q.eq(q.field("status"), "approved"))
      .collect();
    if (
      approved.some((loan) =>
        rangesOverlap(args.startDate, args.endDate, loan.startDate, loan.endDate),
      )
    ) {
      throw new ConvexError("That tool is already lent for part of this range.");
    }

    const requestId = await ctx.db.insert("requests", {
      toolId: args.toolId,
      borrowerId: borrower._id,
      ownerId: tool.ownerId,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
    });

    await ctx.scheduler.runAfter(0, internal.automation.notifyRequestChange, {
      requestId,
      event: "created",
      toolName: tool.name,
      startDate: args.startDate,
      endDate: args.endDate,
      notifyUserId: tool.ownerId,
    });
    return requestId;
  },
});

/** Only the tool owner can approve or decline requests on their tools. */
export const decide = mutation({
  args: {
    requestId: v.id("requests"),
    decision: v.union(v.literal("approved"), v.literal("declined")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request) throw new ConvexError("Request not found.");
    if (request.ownerId !== user._id)
      throw new ConvexError("Only the tool owner can decide this request.");
    if (request.status !== "pending")
      throw new ConvexError("This request was already decided.");

    if (args.decision === "approved") {
      const approved = await ctx.db
        .query("requests")
        .withIndex("by_tool", (q) => q.eq("toolId", request.toolId))
        .filter((q) => q.eq(q.field("status"), "approved"))
        .collect();
      if (
        approved.some((loan) =>
          rangesOverlap(request.startDate, request.endDate, loan.startDate, loan.endDate),
        )
      ) {
        throw new ConvexError("An approved loan already covers part of this range.");
      }
    }

    await ctx.db.patch(args.requestId, { status: args.decision });
    const tool = await ctx.db.get(request.toolId);
    await ctx.scheduler.runAfter(0, internal.automation.notifyRequestChange, {
      requestId: args.requestId,
      event: args.decision,
      toolName: tool?.name ?? "tool",
      startDate: request.startDate,
      endDate: request.endDate,
      notifyUserId: request.borrowerId,
    });
  },
});

/** The lender confirms the tool came back. */
export const markReturned = mutation({
  args: { requestId: v.id("requests") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request) throw new ConvexError("Request not found.");
    if (request.ownerId !== user._id && user.role !== "admin")
      throw new ConvexError("Only the lender can mark this loan returned.");
    if (request.status !== "approved")
      throw new ConvexError("Only an approved loan can be returned.");
    await ctx.db.patch(args.requestId, { status: "returned" });
    const tool = await ctx.db.get(request.toolId);
    await ctx.scheduler.runAfter(0, internal.automation.notifyRequestChange, {
      requestId: args.requestId,
      event: "returned",
      toolName: tool?.name ?? "tool",
      startDate: request.startDate,
      endDate: request.endDate,
      notifyUserId: request.borrowerId,
    });
  },
});

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const requests = await ctx.db
      .query("requests")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();
    return await Promise.all(requests.map((r) => toView(ctx, r)));
  },
});

export const incomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const requests = await ctx.db
      .query("requests")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();
    return await Promise.all(requests.map((r) => toView(ctx, r)));
  },
});

/** Admin only: every loan in the system. */
export const allLoans = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const requests = await ctx.db.query("requests").collect();
    return await Promise.all(requests.map((r) => toView(ctx, r)));
  },
});
