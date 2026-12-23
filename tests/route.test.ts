import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/book/route";
import { getBookingStore } from "@/lib/runtime";

const CONV = "CONV-0123456789ABCDEF";

function resetStore() {
  const globalForBookings = globalThis as Record<string, unknown>;
  const existing = globalForBookings.__retryReceiptStore as { close(): void } | undefined;
  existing?.close();
  delete globalForBookings.__retryReceiptStore;
  return getBookingStore();
}

function bookingRequest(body: string, ip?: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (ip) headers["x-forwarded-for"] = ip;
  return new Request("http://localhost/api/book", {
    method: "POST",
    headers,
    body,
  });
}

function validBody() {
  return JSON.stringify({
    prompt: "Book Desk A tomorrow at 10:00",
    strategy: "naive",
    conversationId: CONV,
    injectLostAcknowledgement: true,
  });
}

describe("POST /api/book", () => {
  beforeEach(() => {
    vi.stubEnv("BOOKINGS_DB_PATH", ":memory:");
    vi.stubEnv("RECORD_RUNS", "false");
    vi.stubEnv("SANDBASE_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    delete (globalThis as Record<string, unknown>).__retryReceiptRunLimiter;
    vi.stubEnv("RUN_LIMIT_PER_VISITOR", "");
    vi.stubEnv("RUN_LIMIT_GLOBAL", "");
    resetStore();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns the validation error for malformed JSON", async () => {
    const response = await POST(bookingRequest("{not json"));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Enter a valid booking request.",
    });
  });

  it("reports the rows created by a valid naive run", async () => {
    const response = await POST(bookingRequest(validBody()));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.outcome).toBe("booked");
    expect(body.bookingsCreated).toBe(2);
    expect(body.attempts.map((attempt: { created: boolean }) => attempt.created)).toEqual([
      true,
      true,
    ]);
  });

  it("counts attempt writes per request during concurrent runs", async () => {
    const responses = await Promise.all([
      POST(bookingRequest(validBody())),
      POST(bookingRequest(validBody())),
    ]);
    const bodies = await Promise.all(responses.map((response) => response.json()));

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(bodies.map((body) => body.bookingsCreated)).toEqual([2, 2]);
  });
});

describe("POST /api/book run limits", () => {
  beforeEach(() => {
    vi.stubEnv("BOOKINGS_DB_PATH", ":memory:");
    vi.stubEnv("RECORD_RUNS", "false");
    vi.stubEnv("SANDBASE_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("RUN_LIMIT_PER_VISITOR", "1");
    delete (globalThis as Record<string, unknown>).__retryReceiptRunLimiter;
    resetStore();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("refuses a second run from the same visitor with 429", async () => {
    const first = await POST(bookingRequest(validBody(), "203.0.113.7"));
    expect(first.status).toBe(200);

    const second = await POST(bookingRequest(validBody(), "203.0.113.7"));
    expect(second.status).toBe(429);
    expect(Number(second.headers.get("Retry-After"))).toBeGreaterThan(0);
    const body = await second.json();
    expect(body.error).toMatch(/^Run limit reached for this visitor\. Try again in about \d+ min\.$/);

    const rowsFromFirst = (await first.json()).bookingsCreated;
    expect(rowsFromFirst).toBe(2);
    expect(getBookingStore().list(CONV)).toHaveLength(2);

    const other = await POST(bookingRequest(validBody(), "203.0.113.8"));
    expect(other.status).toBe(200);
  });
});

describe("POST /api/book intent conversations", () => {
  beforeEach(() => {
    vi.stubEnv("BOOKINGS_DB_PATH", ":memory:");
    vi.stubEnv("RECORD_RUNS", "false");
    vi.stubEnv("SANDBASE_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("RUN_LIMIT_PER_VISITOR", "");
    vi.stubEnv("RUN_LIMIT_GLOBAL", "");
    delete (globalThis as Record<string, unknown>).__retryReceiptRunLimiter;
    resetStore();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function intentBody(strategy: string, conversationId?: string) {
    return JSON.stringify({
      prompt: "Book Desk A tomorrow at 10:00",
      strategy,
      conversationId,
      injectLostAcknowledgement: true,
    });
  }

  it("returns the first receipt when a conversation asks again with intent", async () => {
    const conversationId = "CONV-0123456789ABCDEF";
    const first = await POST(bookingRequest(intentBody("intent", conversationId)));
    const second = await POST(bookingRequest(intentBody("intent", conversationId)));
    const firstJson = await first.json();
    const secondJson = await second.json();

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(firstJson.conversationId).toBe(conversationId);
    expect(secondJson.bookingsCreated).toBe(0);
    expect(secondJson.rowsForIntent).toBe(1);
    expect(getBookingStore().list(CONV)).toHaveLength(1);
  });

  it("documents the fixed-mode gap with rowsForIntent 2", async () => {
    const conversationId = "CONV-0123456789ABCDEF";
    await POST(bookingRequest(intentBody("fixed", conversationId)));
    const second = await POST(bookingRequest(intentBody("fixed", conversationId)));
    const secondJson = await second.json();

    expect(second.status).toBe(200);
    expect(secondJson.rowsForIntent).toBe(2);
    expect(getBookingStore().list(CONV)).toHaveLength(2);
  });

  it("rejects a malformed conversationId with 400", async () => {
    const response = await POST(bookingRequest(intentBody("intent", "CONV-xyz")));
    expect(response.status).toBe(400);
  });

  it("returns only the run conversation's rows in bookings", async () => {
    await POST(bookingRequest(intentBody("fixed", "CONV-AAAAAAAAAAAAAAAA")));
    const response = await POST(bookingRequest(intentBody("fixed", "CONV-BBBBBBBBBBBBBBBB")));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.bookings).toHaveLength(1);
    expect(getBookingStore().list("CONV-AAAAAAAAAAAAAAAA")).toHaveLength(1);
    expect(getBookingStore().list("CONV-BBBBBBBBBBBBBBBB")).toHaveLength(1);
  });
});
