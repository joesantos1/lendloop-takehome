import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin, requireUser } from "./lib";

/**
 * Creates the app profile on first sign-in. Role defaults to "user";
 * promoting someone to admin is a deliberate, out-of-band decision
 * (edit the row in the Convex dashboard) so nobody can self-promote.
 */
export const ensureCurrent = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Not signed in.");
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();
    if (existing) return existing._id;
    return await ctx.db.insert("users", {
      clerkId: identity.subject,
      name: identity.name ?? "Neighbor",
      role: "user",
      trustedLender: false,
    });
  },
});

export const current = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .unique();
    if (!user) return null;
    return {
      id: user._id,
      name: user.name,
      role: user.role,
      trustedLender: user.trustedLender,
    };
  },
});

/** Admin only: mark/unmark a lender as trusted. */
export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new ConvexError("User not found.");
    await ctx.db.patch(args.userId, { trustedLender: args.trusted });
  },
});

/** Admin only: list users so the admin view can manage trusted lenders. */
export const listForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").collect();
    return users.map((user) => ({
      id: user._id,
      name: user.name,
      role: user.role,
      trustedLender: user.trustedLender,
    }));
  },
});

export const whoami = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return { id: user._id, role: user.role };
  },
});
