import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createBookingStore, type BookingStore } from "../lib/booking-store";
import { runWithRetry } from "../lib/retry";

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
      input,
      strategy: "fixed",
      injectLostAcknowledgement: false,
      store,
    });

    expect(run.attempts).toHaveLength(1);
    expect(run.result.alreadyExisted).toBe(false);
    expect(store.list()).toHaveLength(1);
  });

  it("duplicates the booking with naive retry after a lost acknowledgement", async () => {
    const run = await runWithRetry({
      requestId: "REQ-NAIVE",
      input,
      strategy: "naive",
      injectLostAcknowledgement: true,
      store,
    });

    expect(run.attempts).toHaveLength(2);
    expect(run.attempts[0].outcome).toBe("lost_acknowledgement");
    expect(run.attempts[1].outcome).toBe("saved");
    expect(run.attempts[0].operationId).not.toBe(run.attempts[1].operationId);
    expect(run.attempts[0].receiptId).toBeTruthy();
    expect(run.attempts[0].receiptId).not.toBe(run.attempts[1].receiptId);
    expect(store.list()).toHaveLength(2);
  });

  it("returns the original booking with stable request identity", async () => {
    const run = await runWithRetry({
      requestId: "REQ-FIXED",
      input,
      strategy: "fixed",
      injectLostAcknowledgement: true,
      store,
    });

    expect(run.attempts).toHaveLength(2);
    expect(run.attempts[0].operationId).toBe("REQ-FIXED");
    expect(run.attempts[1].operationId).toBe("REQ-FIXED");
    expect(run.attempts[1].outcome).toBe("existing");
    expect(run.result.alreadyExisted).toBe(true);
    expect(store.list()).toHaveLength(1);
  });

  it("still permits a genuinely new booking request", async () => {
    await runWithRetry({
      requestId: "REQ-FIRST",
      input,
      strategy: "fixed",
      injectLostAcknowledgement: true,
      store,
    });
    await runWithRetry({
      requestId: "REQ-SECOND",
      input,
      strategy: "fixed",
      injectLostAcknowledgement: true,
      store,
    });

    expect(store.list()).toHaveLength(2);
    expect(new Set(store.list().map((booking) => booking.receiptId)).size).toBe(2);
  });
});
