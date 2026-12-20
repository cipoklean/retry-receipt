import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/book/route";
import { getBookingStore } from "@/lib/runtime";

function bookingRequest(body: string) {
  return new Request("http://localhost/api/book", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

function validBody() {
  return JSON.stringify({
    prompt: "Book Desk A tomorrow at 10:00",
    strategy: "naive",
    injectLostAcknowledgement: true,
  });
}

describe("POST /api/book", () => {
  beforeEach(() => {
    vi.stubEnv("BOOKINGS_DB_PATH", ":memory:");
    vi.stubEnv("RECORD_RUNS", "false");
    vi.stubEnv("SANDBASE_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    getBookingStore().clear();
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
