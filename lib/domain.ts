export const CATEGORIES = [
  "power tools",
  "garden",
  "kitchen",
  "camping",
  "cleaning",
  "other",
] as const;

export type Category = (typeof CATEGORIES)[number];
export type Role = "admin" | "user";
export type RequestStatus = "pending" | "approved" | "declined" | "returned";

export interface ToolView {
  id: string;
  name: string;
  category: string;
  condition?: string;
  description?: string;
  ownerId?: string;
  ownerName?: string;
  ownerTrusted?: boolean;
  available: boolean;
}

export interface RequestView {
  id: string;
  toolId: string;
  toolName: string;
  borrowerId: string;
  borrowerName: string;
  ownerId: string;
  startDate: string;
  endDate: string;
  status: RequestStatus;
  lastAutomationEvent?: string;
  lastAutomationAt?: number;
}

export interface CurrentUser {
  id: string;
  name: string;
  role: Role;
  trustedLender: boolean;
}

/** Inclusive date-range overlap check on ISO yyyy-mm-dd strings. */
export function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function validateDateRange(startDate: string, endDate: string): string | null {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(startDate) || !iso.test(endDate)) return "Dates must use yyyy-mm-dd.";
  if (endDate < startDate) return "End date must be on or after the start date.";
  return null;
}

export function validateToolInput(input: {
  name: string;
  category: string;
  condition: string;
  description: string;
}): string | null {
  if (input.name.trim().length < 2 || input.name.trim().length > 80)
    return "Tool name must be 2-80 characters.";
  if (!(CATEGORIES as readonly string[]).includes(input.category))
    return "Choose a valid category.";
  if (input.condition.trim().length < 2 || input.condition.trim().length > 60)
    return "Condition must be 2-60 characters.";
  if (input.description.trim().length > 500)
    return "Description must be at most 500 characters.";
  return null;
}

export function isOverdue(
  request: Pick<RequestView, "status" | "endDate">,
  todayIso: string,
): boolean {
  return request.status === "approved" && request.endDate < todayIso;
}

export function relativeTime(timestamp: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}
