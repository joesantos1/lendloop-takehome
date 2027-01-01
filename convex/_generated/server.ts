/* eslint-disable */
/**
 * Minimal placeholder; regenerated with exact types by `npx convex dev`.
 * Runtime behavior is the real Convex builders; only the static types are
 * loosened until codegen runs against a deployment.
 */
import {
  actionGeneric as convexAction,
  httpActionGeneric as convexHttpAction,
  internalActionGeneric as convexInternalAction,
  internalMutationGeneric as convexInternalMutation,
  internalQueryGeneric as convexInternalQuery,
  mutationGeneric as convexMutation,
  queryGeneric as convexQuery,
} from "convex/server";

type Builder = (config: any) => any;

export const query = convexQuery as unknown as Builder;
export const mutation = convexMutation as unknown as Builder;
export const action = convexAction as unknown as Builder;
export const internalQuery = convexInternalQuery as unknown as Builder;
export const internalMutation = convexInternalMutation as unknown as Builder;
export const internalAction = convexInternalAction as unknown as Builder;
export const httpAction = convexHttpAction as unknown as Builder;

export type QueryCtx = {
  db: any;
  auth: { getUserIdentity: () => Promise<any> };
};
export type MutationCtx = QueryCtx & {
  scheduler: {
    runAfter: (delayMs: number, fn: any, args: any) => Promise<any>;
  };
};
export type ActionCtx = {
  runQuery: (fn: any, args: any) => Promise<any>;
  runMutation: (fn: any, args: any) => Promise<any>;
};
