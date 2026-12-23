import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createBookingStore, type BookingStore } from "../lib/booking-store";
import { runWithRetry } from "../lib/retry";
import type { Attempt } from "../lib/types";

const input = {
  desk: "Desk A",
  slot: "2027-01-15T10:00:00Z",
};

describe("Retry Receipt", () => {
  let store: BookingStore;

  beforeEach(() => {
    store = createBookingStore(":memory:");
  });

  afterEach(() => {
    store.close();
  });

  it("saves one booking when there is no fault", async () => {
    const run = await runWithRetry({
      requestId: "REQ-NO-FAULT",
      conversationId: "CONV-0123456789ABCDEF",
      input,
      strategy: "fixed",
      injectLostAcknowledgement: false,
      store,
    });

    expect(run.attempts).toHaveLength(1);
    expect(run.attempts.map((attempt) => attempt.created)).toEqual([true]);
    expect(run.result.alreadyExisted).toBe(false);
    expect(store.list("CONV-0123456789ABCDEF")).toHaveLength(1);
  });

  it("duplicates the booking with naive retry after a lost acknowledgement", async () => {
    const run = await runWithRetry({
      requestId: "REQ-NAIVE",
      conversationId: "CONV-0123456789ABCDEF",
      input,
      strategy: "naive",
      injectLostAcknowledgement: true,
      store,
    });

    expect(run.attempts).toHaveLength(2);
    expect(run.attempts.map((attempt) => attempt.created)).toEqual([true, true]);
    expect(run.attempts[0].outcome).toBe("lost_acknowledgement");
    expect(run.attempts[1].outcome).toBe("saved");
    expect(run.attempts[0].operationId).not.toBe(run.attempts[1].operationId);
    expect(run.attempts[0].receiptId).toBeTruthy();
    expect(run.attempts[0].receiptId).not.toBe(run.attempts[1].receiptId);
    expect(store.list("CONV-0123456789ABCDEF")).toHaveLength(2);
  });

  it("returns the original booking with stable request identity", async () => {
    const run = await runWithRetry({
      requestId: "REQ-FIXED",
      conversationId: "CONV-0123456789ABCDEF",
      input,
      strategy: "fixed",
      injectLostAcknowledgement: true,
      store,
    });

    expect(run.attempts).toHaveLength(2);
    expect(run.attempts.map((attempt) => attempt.created)).toEqual([true, false]);
    expect(run.attempts[0].operationId).toBe("REQ-FIXED");
    expect(run.attempts[1].operationId).toBe("REQ-FIXED");
    expect(run.attempts[1].outcome).toBe("existing");
    expect(run.result.alreadyExisted).toBe(true);
    expect(store.list("CONV-0123456789ABCDEF")).toHaveLength(1);
  });

  it("uses a caller-owned attempt collector", async () => {
    const collector: Attempt[] = [];
    const run = await runWithRetry({
      requestId: "REQ-COLLECTOR",
      conversationId: "CONV-0123456789ABCDEF",
      input,
      strategy: "fixed",
      injectLostAcknowledgement: true,
      store,
      attempts: collector,
    });

    expect(collector).toHaveLength(2);
    expect(run.attempts).toBe(collector);
  });

  it("still permits a genuinely new booking request", async () => {
    await runWithRetry({
      requestId: "REQ-FIRST",
      conversationId: "CONV-0123456789ABCDEF",
      input,
      strategy: "fixed",
      injectLostAcknowledgement: true,
      store,
    });
    await runWithRetry({
      requestId: "REQ-SECOND",
      conversationId: "CONV-0123456789ABCDEF",
      input,
      strategy: "fixed",
      injectLostAcknowledgement: true,
      store,
    });

    expect(store.list("CONV-0123456789ABCDEF")).toHaveLength(2);
    expect(new Set(store.list("CONV-0123456789ABCDEF").map((booking) => booking.receiptId)).size).toBe(2);
  });
});

describe("intent identity", () => {
  let store: BookingStore;

  beforeEach(() => {
    store = createBookingStore(":memory:");
  });

  afterEach(() => {
    store.close();
  });

  it("writes one row when two requests share a conversation", async () => {
    const first = await runWithRetry({
      requestId: "REQ-INTENT-1",
      conversationId: "CONV-0123456789ABCDEF",
      input,
      strategy: "intent",
      injectLostAcknowledgement: true,
      store,
    });
    const second = await runWithRetry({
      requestId: "REQ-INTENT-2",
      conversationId: "CONV-0123456789ABCDEF",
      input,
      strategy: "intent",
      injectLostAcknowledgement: true,
      store,
    });

    expect(store.list("CONV-0123456789ABCDEF")).toHaveLength(1);
    expect(second.result.receiptId).toBe(first.result.receiptId);
    expect(second.result.alreadyExisted).toBe(true);
    expect(second.attempts[0].operationId).toBe(first.attempts[0].operationId);
  });

  it("writes two rows for two conversations", async () => {
    await runWithRetry({
      requestId: "REQ-INTENT-1",
      conversationId: "CONV-0123456789ABCDEF",
      input,
      strategy: "intent",
      injectLostAcknowledgement: true,
      store,
    });
    await runWithRetry({
      requestId: "REQ-INTENT-2",
      conversationId: "CONV-FEDCBA9876543210",
      input,
      strategy: "intent",
      injectLostAcknowledgement: true,
      store,
    });

    expect(store.list("CONV-0123456789ABCDEF")).toHaveLength(1);
    expect(store.list("CONV-FEDCBA9876543210")).toHaveLength(1);
  });

  it("documents the fixed-mode gap: asking again writes a second row", async () => {
    await runWithRetry({
      requestId: "REQ-FIXED-1",
      conversationId: "CONV-0123456789ABCDEF",
      input,
      strategy: "fixed",
      injectLostAcknowledgement: true,
      store,
    });
    await runWithRetry({
      requestId: "REQ-FIXED-2",
      conversationId: "CONV-0123456789ABCDEF",
      input,
      strategy: "fixed",
      injectLostAcknowledgement: true,
      store,
    });

    expect(store.list("CONV-0123456789ABCDEF")).toHaveLength(2);
  });
});
