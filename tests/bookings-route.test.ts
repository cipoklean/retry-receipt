import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET } from "@/app/api/bookings/route";
import { POST } from "@/app/api/book/route";
import { getBookingStore } from "@/lib/runtime";

const CONV_A = "CONV-AAAAAAAAAAAAAAAA";
const CONV_B = "CONV-BBBBBBBBBBBBBBBB";

function resetStore() {
  const globalForBookings = globalThis as Record<string, unknown>;
  const existing = globalForBookings.__retryReceiptStore as { close(): void } | undefined;
  existing?.close();
  delete globalForBookings.__retryReceiptStore;
  return getBookingStore();
}

function scoped(method: string, query?: string) {
  return new Request(`http://localhost/api/bookings${query ?? ""}`, { method });
}

async function seed(conversationId: string) {
  await POST(new Request("http://localhost/api/book", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: "Book Desk A tomorrow at 10:00",
      strategy: "naive",
      conversationId,
      injectLostAcknowledgement: true,
    }),
  }));
}

describe("/api/bookings", () => {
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

  it("rejects GET and DELETE without or with an invalid conversation ID", async () => {
    await seed(CONV_A);

    for (const request of [
      scoped("GET"),
      scoped("GET", "?conversationId=abc"),
      scoped("DELETE"),
      scoped("DELETE", "?conversationId=CONV-nope"),
    ]) {
      const response = request.method === "GET" ? await GET(request) : await DELETE(request);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "Enter a valid conversation ID." });
    }
    expect(getBookingStore().list(CONV_A)).toHaveLength(2);
  });

  it("GET returns only the conversation's own rows", async () => {
    await seed(CONV_A);
    await seed(CONV_B);

    const response = await GET(scoped("GET", `?conversationId=${CONV_A}`));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.bookings).toHaveLength(2);
  });

  it("DELETE removes only that conversation's rows", async () => {
    await seed(CONV_A);
    await seed(CONV_B);

    const response = await DELETE(scoped("DELETE", `?conversationId=${CONV_A}`));
    expect(response.status).toBe(200);
    expect(getBookingStore().list(CONV_A)).toHaveLength(0);
    expect(getBookingStore().list(CONV_B)).toHaveLength(2);
  });
});
