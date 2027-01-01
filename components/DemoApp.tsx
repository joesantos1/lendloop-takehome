"use client";

/**
 * Demo mode: runs the full experience with fictional in-memory data when
 * Clerk/Convex keys are not configured, so a reviewer can click through
 * every flow with zero accounts. The same rules (ownership, overlap,
 * validation) are mirrored here; in configured mode they are enforced by
 * Convex functions instead. Nothing here persists or leaves the browser.
 */
import { useMemo, useState } from "react";
import {
  rangesOverlap,
  validateDateRange,
  validateToolInput,
  type CurrentUser,
  type RequestView,
  type ToolView,
} from "@/lib/domain";
import { Board, type BoardActions } from "./Board";

const DEMO_USERS: CurrentUser[] = [
  { id: "demo-ana", name: "Ana (demo neighbor)", role: "user", trustedLender: true },
  { id: "demo-ben", name: "Ben (demo neighbor)", role: "user", trustedLender: false },
  { id: "demo-admin", name: "Ada (demo admin)", role: "admin", trustedLender: false },
];

const seedTools: ToolView[] = [
  { id: "t1", name: "Cordless drill", category: "power tools", condition: "Good", description: "18V drill with two batteries and a bit set.", ownerId: "demo-ana", ownerName: "Ana (demo neighbor)", ownerTrusted: true, available: true },
  { id: "t2", name: "Extension ladder", category: "garden", condition: "Sturdy", description: "6 m aluminium ladder, great for gutters.", ownerId: "demo-ben", ownerName: "Ben (demo neighbor)", ownerTrusted: false, available: true },
  { id: "t3", name: "Stand mixer", category: "kitchen", condition: "Like new", description: "5 L bowl, whisk and dough hook included.", ownerId: "demo-ana", ownerName: "Ana (demo neighbor)", ownerTrusted: true, available: true },
  { id: "t4", name: "4-person tent", category: "camping", condition: "Good", description: "Waterproof, sets up in ten minutes.", ownerId: "demo-ben", ownerName: "Ben (demo neighbor)", ownerTrusted: false, available: false },
];

function isoDaysFromNow(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

const seedRequests: RequestView[] = [
  {
    id: "r1", toolId: "t4", toolName: "4-person tent",
    borrowerId: "demo-ana", borrowerName: "Ana (demo neighbor)", ownerId: "demo-ben",
    startDate: isoDaysFromNow(-6), endDate: isoDaysFromNow(-2), status: "approved",
    lastAutomationEvent: "Overdue reminder sent", lastAutomationAt: Date.now() - 2 * 24 * 3600 * 1000,
  },
  {
    id: "r2", toolId: "t1", toolName: "Cordless drill",
    borrowerId: "demo-ben", borrowerName: "Ben (demo neighbor)", ownerId: "demo-ana",
    startDate: isoDaysFromNow(2), endDate: isoDaysFromNow(4), status: "pending",
    lastAutomationEvent: "Mock notification (created) — n8n not configured",
    lastAutomationAt: Date.now() - 3600 * 1000,
  },
];

let counter = 100;
const nextId = () => `demo-${counter++}`;

export function DemoApp() {
  const [userId, setUserId] = useState(DEMO_USERS[0].id);
  const [tools, setTools] = useState(seedTools);
  const [requests, setRequests] = useState(seedRequests);
  const [trusted, setTrusted] = useState<Record<string, boolean>>(
    Object.fromEntries(DEMO_USERS.map((u) => [u.id, u.trustedLender])),
  );
  const user = DEMO_USERS.find((u) => u.id === userId) ?? DEMO_USERS[0];

  const toolsWithAvailability = useMemo(
    () =>
      tools.map((tool) => ({
        ...tool,
        ownerTrusted: trusted[tool.ownerId ?? ""] ?? false,
        available: !requests.some((r) => r.toolId === tool.id && r.status === "approved"),
      })),
    [tools, requests, trusted],
  );

  const notify = (requestId: string, event: string) =>
    setRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? { ...r, lastAutomationEvent: `Mock notification (${event}) — n8n not configured`, lastAutomationAt: Date.now() }
          : r,
      ),
    );

  const actions: BoardActions = {
    createTool: async (input) => {
      const error = validateToolInput(input);
      if (error) throw new Error(error);
      setTools((prev) => [
        ...prev,
        { id: nextId(), ...input, ownerId: user.id, ownerName: user.name, ownerTrusted: trusted[user.id], available: true },
      ]);
    },
    updateTool: async (toolId, input) => {
      const error = validateToolInput(input);
      if (error) throw new Error(error);
      setTools((prev) =>
        prev.map((tool) => {
          if (tool.id !== toolId) return tool;
          if (tool.ownerId !== user.id) throw new Error("You can only edit your own listings.");
          return { ...tool, ...input };
        }),
      );
    },
    removeTool: async (toolId) => {
      setTools((prev) =>
        prev.filter((tool) => {
          if (tool.id !== toolId) return true;
          if (tool.ownerId !== user.id && user.role !== "admin")
            throw new Error("You can only remove your own listings.");
          return false;
        }),
      );
    },
    requestTool: async (toolId, startDate, endDate) => {
      const error = validateDateRange(startDate, endDate);
      if (error) throw new Error(error);
      const tool = tools.find((t) => t.id === toolId);
      if (!tool) throw new Error("Tool not found.");
      if (tool.ownerId === user.id) throw new Error("You cannot borrow your own tool.");
      if (
        requests.some(
          (r) => r.toolId === toolId && r.status === "approved" &&
            rangesOverlap(startDate, endDate, r.startDate, r.endDate),
        )
      )
        throw new Error("That tool is already lent for part of this range.");
      const id = nextId();
      setRequests((prev) => [
        ...prev,
        {
          id, toolId, toolName: tool.name, borrowerId: user.id, borrowerName: user.name,
          ownerId: tool.ownerId ?? "", startDate, endDate, status: "pending",
        },
      ]);
      notify(id, "created");
    },
    decide: async (requestId, decision) => {
      setRequests((prev) =>
        prev.map((r) => {
          if (r.id !== requestId) return r;
          if (r.ownerId !== user.id) throw new Error("Only the tool owner can decide this request.");
          if (r.status !== "pending") throw new Error("This request was already decided.");
          return { ...r, status: decision };
        }),
      );
      notify(requestId, decision);
    },
    markReturned: async (requestId) => {
      setRequests((prev) =>
        prev.map((r) => {
          if (r.id !== requestId) return r;
          if (r.ownerId !== user.id && user.role !== "admin")
            throw new Error("Only the lender can mark this loan returned.");
          return { ...r, status: "returned" };
        }),
      );
      notify(requestId, "returned");
    },
    setTrusted: async (targetId, value) => {
      if (user.role !== "admin") throw new Error("Admin role required.");
      setTrusted((prev) => ({ ...prev, [targetId]: value }));
    },
  };

  return (
    <>
      <div className="card">
        <strong>Demo mode</strong>
        <p className="small muted">
          Clerk/Convex keys are not configured, so this runs on fictional
          in-memory data. Switch the demo user to see owner, borrower and
          admin views. Configure the environment variables in the README for
          the real Clerk + Convex experience.
        </p>
        <label>
          Acting as
          <select value={userId} onChange={(event) => setUserId(event.target.value)}>
            {DEMO_USERS.map((demoUser) => (
              <option key={demoUser.id} value={demoUser.id}>
                {demoUser.name} — {demoUser.role}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Board
        user={{ ...user, trustedLender: trusted[user.id] }}
        tools={toolsWithAvailability}
        myRequests={requests.filter((r) => r.borrowerId === user.id)}
        incomingRequests={requests.filter((r) => r.ownerId === user.id)}
        allLoans={requests}
        lenders={DEMO_USERS.map((u) => ({ id: u.id, name: u.name, trustedLender: trusted[u.id] }))}
        actions={actions}
      />
    </>
  );
}
