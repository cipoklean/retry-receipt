import { describe, expect, it } from "vitest";
import { tracePropagationTargets } from "@/lib/trace-propagation";

function matches(s: string) {
  return tracePropagationTargets.some((p) => p.test(s));
}

describe("tracePropagationTargets", () => {
  it("excludes /api/book but nothing else", () => {
    expect(matches("/api/book")).toBe(false);
    expect(matches("/api/bookings")).toBe(true);
    expect(matches("/api/bookings?conversationId=CONV-0123456789ABCDEF")).toBe(true);
    expect(matches("/lab")).toBe(true);
    expect(matches("/")).toBe(true);
  });

  it("never matches full URLs", () => {
    expect(matches("https://retry-receipt.158-180-57-167.sslip.io/api/book")).toBe(false);
    expect(matches("https://retry-receipt.158-180-57-167.sslip.io/api/bookings")).toBe(false);
  });
});
