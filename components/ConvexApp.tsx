"use client";

/**
 * Configured mode: Clerk authentication + Convex data.
 * Public visitors see name/category only (tools:listPublic); signed-in
 * users get the full board. All authorization is enforced in Convex.
 */
import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { useEffect } from "react";
import { api } from "@/convex/_generated/api";
import { Board, type BoardActions } from "./Board";

export function ConvexApp() {
  const { isSignedIn, isLoaded } = useAuth();
  const publicTools = useQuery(api.tools.listPublic);
  const ensureCurrent = useMutation(api.users.ensureCurrent);
  const current = useQuery(api.users.current, isSignedIn ? {} : "skip");
  const tools = useQuery(api.tools.listAll, isSignedIn && current ? {} : "skip");
  const myRequests = useQuery(api.requests.myRequests, isSignedIn && current ? {} : "skip");
  const incoming = useQuery(api.requests.incomingRequests, isSignedIn && current ? {} : "skip");
  const allLoans = useQuery(
    api.requests.allLoans,
    current?.role === "admin" ? {} : "skip",
  );
  const lenders = useQuery(
    api.users.listForAdmin,
    current?.role === "admin" ? {} : "skip",
  );

  const createTool = useMutation(api.tools.create);
  const updateTool = useMutation(api.tools.update);
  const removeTool = useMutation(api.tools.remove);
  const requestTool = useMutation(api.requests.create);
  const decide = useMutation(api.requests.decide);
  const markReturned = useMutation(api.requests.markReturned);
  const setTrusted = useMutation(api.users.setTrustedLender);

  useEffect(() => {
    if (isSignedIn) void ensureCurrent({});
  }, [isSignedIn, ensureCurrent]);

  if (!isLoaded) return <p className="muted">Loading…</p>;

  if (!isSignedIn) {
    return (
      <section>
        <div className="row spread">
          <h2>Available tools</h2>
          <SignInButton mode="modal">
            <button className="primary">Sign in to lend or borrow</button>
          </SignInButton>
        </div>
        <p className="small muted">
          Signed-out visitors see tool names and categories only — no owner
          details.
        </p>
        <div className="grid">
          {(publicTools ?? []).map((tool: { id: string; name: string; category: string }) => (
            <div className="card" key={tool.id}>
              <strong>{tool.name}</strong>
              <p className="small muted">{tool.category}</p>
            </div>
          ))}
        </div>
        {publicTools && publicTools.length === 0 && (
          <p className="muted">No tools listed yet. Sign in to list the first one.</p>
        )}
      </section>
    );
  }

  if (!current || !tools || !myRequests || !incoming)
    return <p className="muted">Loading your board…</p>;

  const actions: BoardActions = {
    createTool: async (input) => void (await createTool(input)),
    updateTool: async (toolId, input) => void (await updateTool({ toolId, ...input })),
    removeTool: async (toolId) => void (await removeTool({ toolId })),
    requestTool: async (toolId, startDate, endDate) =>
      void (await requestTool({ toolId, startDate, endDate })),
    decide: async (requestId, decision) => void (await decide({ requestId, decision })),
    markReturned: async (requestId) => void (await markReturned({ requestId })),
    setTrusted: async (userId, trusted) => void (await setTrusted({ userId, trusted })),
  };

  return (
    <>
      <div className="row spread">
        <p className="muted">
          Signed in as {current.name} ({current.role})
          {current.trustedLender ? " · ★ Trusted Lender" : ""}
        </p>
        <UserButton />
      </div>
      <Board
        user={current}
        tools={tools}
        myRequests={myRequests}
        incomingRequests={incoming}
        allLoans={allLoans}
        lenders={lenders}
        actions={actions}
      />
    </>
  );
}
