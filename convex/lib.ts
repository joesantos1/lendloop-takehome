import { ConvexError } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

type Ctx = QueryCtx | MutationCtx;

/**
 * Authorization is enforced here, in Convex functions, never only in the UI.
 * Every authenticated function resolves the caller from the Clerk identity
 * and checks ownership/role before reading or writing.
 */
export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("Not signed in.");
  const user = await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
    .unique();
  if (!user) throw new ConvexError("User profile not initialized.");
  return user;
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") throw new ConvexError("Admin role required.");
  return user;
}

export async function getToolOrThrow(ctx: Ctx, toolId: Id<"tools">) {
  const tool = await ctx.db.get(toolId);
  if (!tool || tool.removed) throw new ConvexError("Tool not found.");
  return tool;
}

export async function isToolAvailable(
  ctx: Ctx,
  toolId: Id<"tools">,
): Promise<boolean> {
  const approved = await ctx.db
    .query("requests")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .filter((q) => q.eq(q.field("status"), "approved"))
    .collect();
  return approved.length === 0;
}

export function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function assertValidDateRange(startDate: string, endDate: string) {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(startDate) || !iso.test(endDate))
    throw new ConvexError("Dates must use yyyy-mm-dd.");
  if (endDate < startDate)
    throw new ConvexError("End date must be on or after the start date.");
}

const CATEGORIES = ["power tools", "garden", "kitchen", "camping", "cleaning", "other"];

export function assertValidToolInput(input: {
  name: string;
  category: string;
  condition: string;
  description: string;
}) {
  if (input.name.trim().length < 2 || input.name.trim().length > 80)
    throw new ConvexError("Tool name must be 2-80 characters.");
  if (!CATEGORIES.includes(input.category))
    throw new ConvexError("Choose a valid category.");
  if (input.condition.trim().length < 2 || input.condition.trim().length > 60)
    throw new ConvexError("Condition must be 2-60 characters.");
  if (input.description.trim().length > 500)
    throw new ConvexError("Description must be at most 500 characters.");
}
