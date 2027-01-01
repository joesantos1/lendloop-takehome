import { describe, expect, it } from "vitest";
import {
  isOverdue,
  rangesOverlap,
  validateDateRange,
  validateToolInput,
} from "@/lib/domain";
import { signPayload, verifyPayload } from "@/lib/hmac";

describe("date ranges", () => {
  it("detects inclusive overlaps", () => {
    expect(rangesOverlap("2027-01-01", "2027-01-05", "2027-01-05", "2027-01-07")).toBe(true);
    expect(rangesOverlap("2027-01-01", "2027-01-03", "2027-01-04", "2027-01-07")).toBe(false);
  });

  it("rejects malformed and reversed ranges", () => {
    expect(validateDateRange("01/01/2027", "2027-01-02")).not.toBeNull();
    expect(validateDateRange("2027-01-05", "2027-01-01")).not.toBeNull();
    expect(validateDateRange("2027-01-01", "2027-01-01")).toBeNull();
  });

  it("flags only approved past-due loans as overdue", () => {
    expect(isOverdue({ status: "approved", endDate: "2027-01-01" }, "2027-01-02")).toBe(true);
    expect(isOverdue({ status: "returned", endDate: "2027-01-01" }, "2027-01-02")).toBe(false);
    expect(isOverdue({ status: "approved", endDate: "2027-01-03" }, "2027-01-02")).toBe(false);
  });
});

describe("tool input validation", () => {
  const valid = {
    name: "Cordless drill",
    category: "power tools",
    condition: "Good",
    description: "Two batteries included.",
  };
  it("accepts a valid listing", () => {
    expect(validateToolInput(valid)).toBeNull();
  });
  it("rejects unknown categories and oversized fields", () => {
    expect(validateToolInput({ ...valid, category: "vehicles" })).not.toBeNull();
    expect(validateToolInput({ ...valid, name: "x" })).not.toBeNull();
    expect(validateToolInput({ ...valid, description: "a".repeat(501) })).not.toBeNull();
  });
});

describe("HMAC signing", () => {
  const secret = "test-secret-not-a-real-credential";
  const body = JSON.stringify({ event: "created", requestId: "abc" });

  it("verifies a fresh, correctly signed payload", async () => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = await signPayload(secret, timestamp, body);
    await expect(verifyPayload(secret, timestamp, body, signature)).resolves.toBe(true);
  });

  it("rejects tampered bodies, wrong secrets and stale timestamps", async () => {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = await signPayload(secret, timestamp, body);
    await expect(
      verifyPayload(secret, timestamp, body.replace("created", "approved"), signature),
    ).resolves.toBe(false);
    await expect(verifyPayload("other-secret", timestamp, body, signature)).resolves.toBe(false);

    const stale = String(Math.floor(Date.now() / 1000) - 3600);
    const staleSignature = await signPayload(secret, stale, body);
    await expect(verifyPayload(secret, stale, body, staleSignature)).resolves.toBe(false);
  });
});
