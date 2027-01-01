/* eslint-disable */
/**
 * Function references by name; regenerated exactly by `npx convex dev`.
 */
import { makeFunctionReference } from "convex/server";

const ref = (name: string) => makeFunctionReference(name) as any;

export const api = {
  users: {
    ensureCurrent: ref("users:ensureCurrent"),
    current: ref("users:current"),
    setTrustedLender: ref("users:setTrustedLender"),
    listForAdmin: ref("users:listForAdmin"),
  },
  tools: {
    listPublic: ref("tools:listPublic"),
    listAll: ref("tools:listAll"),
    create: ref("tools:create"),
    update: ref("tools:update"),
    remove: ref("tools:remove"),
  },
  requests: {
    create: ref("requests:create"),
    decide: ref("requests:decide"),
    markReturned: ref("requests:markReturned"),
    myRequests: ref("requests:myRequests"),
    incomingRequests: ref("requests:incomingRequests"),
    allLoans: ref("requests:allLoans"),
  },
};

export const internal = {
  automation: {
    recordEvent: ref("automation:recordEvent"),
    notifyRequestChange: ref("automation:notifyRequestChange"),
    overdueLoans: ref("automation:overdueLoans"),
  },
};
