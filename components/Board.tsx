"use client";

import { useState, type FormEvent } from "react";
import {
  CATEGORIES,
  isOverdue,
  relativeTime,
  type CurrentUser,
  type RequestView,
  type ToolView,
} from "@/lib/domain";

export interface BoardActions {
  createTool: (input: {
    name: string;
    category: string;
    condition: string;
    description: string;
  }) => Promise<void>;
  updateTool: (
    toolId: string,
    input: { name: string; category: string; condition: string; description: string },
  ) => Promise<void>;
  removeTool: (toolId: string) => Promise<void>;
  requestTool: (toolId: string, startDate: string, endDate: string) => Promise<void>;
  decide: (requestId: string, decision: "approved" | "declined") => Promise<void>;
  markReturned: (requestId: string) => Promise<void>;
  setTrusted?: (userId: string, trusted: boolean) => Promise<void>;
}

interface Props {
  user: CurrentUser;
  tools: ToolView[];
  myRequests: RequestView[];
  incomingRequests: RequestView[];
  allLoans?: RequestView[];
  lenders?: { id: string; name: string; trustedLender: boolean }[];
  actions: BoardActions;
}

function RequestCard({
  request,
  user,
  actions,
  showBorrower,
}: {
  request: RequestView;
  user: CurrentUser;
  actions: BoardActions;
  showBorrower?: boolean;
}) {
  const [error, setError] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  const overdue = isOverdue(request, today);
  const run = async (fn: () => Promise<void>) => {
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  };
  return (
    <div className="card">
      <div className="row spread">
        <strong>{request.toolName}</strong>
        <span className={`badge ${overdue ? "warn" : request.status === "approved" ? "" : "muted"}`}>
          {overdue ? "overdue" : request.status}
        </span>
      </div>
      <p className="small muted">
        {request.startDate} → {request.endDate}
        {showBorrower ? ` · requested by ${request.borrowerName}` : ""}
      </p>
      {request.lastAutomationEvent && (
        <p className="small muted">
          Automation: {request.lastAutomationEvent}
          {request.lastAutomationAt
            ? ` · ${relativeTime(request.lastAutomationAt)}`
            : ""}
        </p>
      )}
      <div className="row">
        {request.status === "pending" && request.ownerId === user.id && (
          <>
            <button className="primary" onClick={() => run(() => actions.decide(request.id, "approved"))}>
              Approve
            </button>
            <button onClick={() => run(() => actions.decide(request.id, "declined"))}>
              Decline
            </button>
          </>
        )}
        {request.status === "approved" &&
          (request.ownerId === user.id || user.role === "admin") && (
            <button className="primary" onClick={() => run(() => actions.markReturned(request.id))}>
              Mark returned
            </button>
          )}
      </div>
      {error && <p className="error small">{error}</p>}
    </div>
  );
}

export function Board({ user, tools, myRequests, incomingRequests, allLoans, lenders, actions }: Props) {
  const [category, setCategory] = useState("all");
  const [view, setView] = useState<"board" | "mine" | "requests" | "incoming" | "admin">("board");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<ToolView | null>(null);
  const [borrowDates, setBorrowDates] = useState<Record<string, { start: string; end: string }>>({});

  const run = async (fn: () => Promise<void>) => {
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  const visibleTools = tools.filter((tool) => category === "all" || tool.category === category);
  const myListings = tools.filter((tool) => tool.ownerId === user.id);

  const submitTool = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = {
      name: String(form.get("name") ?? ""),
      category: String(form.get("category") ?? "other"),
      condition: String(form.get("condition") ?? ""),
      description: String(form.get("description") ?? ""),
    };
    void run(async () => {
      if (editing) {
        await actions.updateTool(editing.id, input);
        setEditing(null);
      } else {
        await actions.createTool(input);
      }
      (event.target as HTMLFormElement).reset();
    });
  };

  return (
    <>
      <div className="row tabs" role="tablist" aria-label="Views">
        {(
          [
            ["board", "All tools"],
            ["mine", "My listings"],
            ["requests", "My requests"],
            ["incoming", "Incoming requests"],
            ...(user.role === "admin" ? [["admin", "Admin"] as const] : []),
          ] as const
        ).map(([key, label]) => (
          <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>
            {label}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}

      {(view === "board" || view === "mine") && (
        <section>
          <div className="row spread">
            <h2>{view === "board" ? "Tools in the neighborhood" : "My listings"}</h2>
            <select
              aria-label="Filter by category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              style={{ width: "auto" }}
            >
              <option value="all">All categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div className="grid">
            {(view === "board" ? visibleTools : myListings).map((tool) => {
              const dates = borrowDates[tool.id] ?? { start: "", end: "" };
              const mine = tool.ownerId === user.id;
              return (
                <div className="card" key={tool.id}>
                  <div className="row spread">
                    <strong>{tool.name}</strong>
                    <span className={`badge ${tool.available ? "" : "muted"}`}>
                      {tool.available ? "available" : "on loan"}
                    </span>
                  </div>
                  <p className="small muted">
                    {tool.category} · {tool.condition} · lent by {tool.ownerName}
                    {tool.ownerTrusted ? " · ★ Trusted Lender" : ""}
                  </p>
                  <p className="small">{tool.description}</p>
                  {!mine && (
                    <>
                      <label>
                        From
                        <input
                          type="date"
                          value={dates.start}
                          onChange={(event) =>
                            setBorrowDates({ ...borrowDates, [tool.id]: { ...dates, start: event.target.value } })
                          }
                        />
                      </label>
                      <label>
                        Until
                        <input
                          type="date"
                          value={dates.end}
                          onChange={(event) =>
                            setBorrowDates({ ...borrowDates, [tool.id]: { ...dates, end: event.target.value } })
                          }
                        />
                      </label>
                      <button
                        className="primary"
                        onClick={() => run(() => actions.requestTool(tool.id, dates.start, dates.end))}
                      >
                        Request to borrow
                      </button>
                    </>
                  )}
                  {(mine || user.role === "admin") && (
                    <div className="row" style={{ marginTop: 8 }}>
                      {mine && <button onClick={() => setEditing(tool)}>Edit</button>}
                      <button className="danger" onClick={() => run(() => actions.removeTool(tool.id))}>
                        Remove listing
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {(view === "board" ? visibleTools : myListings).length === 0 && (
            <p className="muted">No tools here yet.</p>
          )}
        </section>
      )}

      {view === "requests" && (
        <section>
          <h2>My requests</h2>
          {myRequests.map((request) => (
            <RequestCard key={request.id} request={request} user={user} actions={actions} />
          ))}
          {myRequests.length === 0 && <p className="muted">You have not requested anything yet.</p>}
        </section>
      )}

      {view === "incoming" && (
        <section>
          <h2>Incoming requests</h2>
          {incomingRequests.map((request) => (
            <RequestCard key={request.id} request={request} user={user} actions={actions} showBorrower />
          ))}
          {incomingRequests.length === 0 && <p className="muted">No requests on your tools yet.</p>}
        </section>
      )}

      {view === "admin" && user.role === "admin" && (
        <section>
          <h2>All loans</h2>
          {(allLoans ?? []).map((request) => (
            <RequestCard key={request.id} request={request} user={user} actions={actions} showBorrower />
          ))}
          <h2>Lenders</h2>
          {(lenders ?? []).map((lender) => (
            <div className="card row spread" key={lender.id}>
              <span>
                {lender.name} {lender.trustedLender && <span className="badge">★ Trusted Lender</span>}
              </span>
              {actions.setTrusted && (
                <button onClick={() => run(() => actions.setTrusted!(lender.id, !lender.trustedLender))}>
                  {lender.trustedLender ? "Remove trusted mark" : "Mark as Trusted Lender"}
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      <section>
        <h2>{editing ? `Edit “${editing.name}”` : "List a tool"}</h2>
        <form className="card" onSubmit={submitTool} key={editing?.id ?? "new"}>
          <label>
            Name
            <input name="name" required defaultValue={editing?.name ?? ""} placeholder="Cordless drill" />
          </label>
          <label>
            Category
            <select name="category" defaultValue={editing?.category ?? "power tools"}>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>
          <label>
            Condition
            <input name="condition" required defaultValue={editing?.condition ?? ""} placeholder="Good, battery included" />
          </label>
          <label>
            Short description
            <textarea name="description" rows={3} maxLength={500} defaultValue={editing?.description ?? ""} />
          </label>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="primary" type="submit">
              {editing ? "Save changes" : "List tool"}
            </button>
            {editing && <button type="button" onClick={() => setEditing(null)}>Cancel</button>}
          </div>
        </form>
      </section>
    </>
  );
}
