import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  assertValidToolInput,
  getToolOrThrow,
  isToolAvailable,
  requireAdmin,
  requireUser,
} from "./lib";

/**
 * Public board: name and category only. Owner identity, condition and
 * description are deliberately withheld from signed-out visitors
 * (data minimization); they appear only in the authenticated view.
 */
export const listPublic = query({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .filter((q) => q.eq(q.field("removed"), false))
      .collect();
    const visible: { id: string; name: string; category: string }[] = [];
    for (const tool of tools) {
      if (await isToolAvailable(ctx, tool._id)) {
        visible.push({ id: tool._id, name: tool.name, category: tool.category });
      }
    }
    return visible;
  },
});

/** Authenticated board: full listing details plus availability status. */
export const listAll = query({
  args: { category: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireUser(ctx);
    const tools = args.category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) => q.eq("category", args.category!))
          .filter((q) => q.eq(q.field("removed"), false))
          .collect()
      : await ctx.db
          .query("tools")
          .filter((q) => q.eq(q.field("removed"), false))
          .collect();
    return await Promise.all(
      tools.map(async (tool) => {
        const owner = await ctx.db.get(tool.ownerId);
        return {
          id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          ownerId: tool.ownerId,
          ownerName: owner?.name ?? "Neighbor",
          ownerTrusted: owner?.trustedLender ?? false,
          available: await isToolAvailable(ctx, tool._id),
        };
      }),
    );
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    assertValidToolInput(args);
    return await ctx.db.insert("tools", {
      ownerId: user._id,
      name: args.name.trim(),
      category: args.category,
      condition: args.condition.trim(),
      description: args.description.trim(),
      removed: false,
    });
  },
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await getToolOrThrow(ctx, args.toolId);
    if (tool.ownerId !== user._id)
      throw new ConvexError("You can only edit your own listings.");
    assertValidToolInput(args);
    await ctx.db.patch(args.toolId, {
      name: args.name.trim(),
      category: args.category,
      condition: args.condition.trim(),
      description: args.description.trim(),
    });
  },
});

/** Owners delete their own listings; admins can remove any listing. */
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await getToolOrThrow(ctx, args.toolId);
    if (tool.ownerId !== user._id && user.role !== "admin")
      throw new ConvexError("You can only remove your own listings.");
    // Soft delete keeps loan history and automation audit rows intact.
    await ctx.db.patch(args.toolId, { removed: true });
  },
});

export const removeAsAdmin = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await getToolOrThrow(ctx, args.toolId);
    await ctx.db.patch(args.toolId, { removed: true });
  },
});
