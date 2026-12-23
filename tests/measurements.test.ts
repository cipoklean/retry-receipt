import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { saveMeasurement, type RunRecord } from "../lib/measurements";
import type { Attempt } from "../lib/types";

const attempts: Attempt[] = [
  {
    attempt: 1,
    operationId: "REQ-MEASURE",
    outcome: "saved",
    receiptId: "BK-1",
    bookingId: "booking-1",
    created: true,
  },
  {
    attempt: 2,
    operationId: "REQ-MEASURE",
    outcome: "existing",
    receiptId: "BK-1",
    bookingId: "booking-1",
    created: false,
  },
];

function record(overrides: Partial<RunRecord>): RunRecord {
  return {
    status: "ok",
    prompt: "Book Desk A tomorrow at 10:00",
    requestId: "REQ-MEASURE",
    traceId: null,
    strategy: "fixed",
    faultInjected: false,
    latencyMs: 12,
    attempts,
    bookingsCreated: 1,
    outcome: "booked",
    model: "deterministic-parser",
    modelUsed: false,
    inputTokens: null,
    outputTokens: null,
    totalTokens: null,
    estimatedCostUsd: null,
    ...overrides,
  };
}

describe("saveMeasurement", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("records ok and error runs as key-ordered JSON lines", () => {
    vi.stubEnv("RECORD_RUNS", "true");
    const directory = mkdtempSync(join(tmpdir(), "rr-measurements-"));
    const filename = join(directory, "runs.jsonl");

    saveMeasurement(record({ requestId: "REQ-OK" }), filename);
    saveMeasurement(
      record({
        status: "error",
        error: "model failed",
        prompt: "Book Desk B tomorrow at 10:00",
        requestId: "REQ-ERROR",
      }),
      filename,
    );

    const lines = readFileSync(filename, "utf8").split("\n").filter(Boolean);
    expect(lines).toHaveLength(2);
    const first = JSON.parse(lines[0]);
    const second = JSON.parse(lines[1]);
    expect(Object.keys(first)).toEqual([
      "recordedAt",
      "gitRevision",
      "status",
      "requestId",
      "conversationId",
      "replyFrom",
      "answerSource",
      "rowsForIntent",
      "modelCalls",
      "commitToReplyMs",
      "answerReceiptVerified",
      "traceId",
      "prompt",
      "strategy",
      "faultInjected",
      "outcome",
      "model",
      "modelUsed",
      "latencyMs",
      "inputTokens",
      "outputTokens",
      "totalTokens",
      "estimatedCostUsd",
      "bookingsCreated",
      "bookingIds",
      "attempts",
    ]);
    expect(second.status).toBe("error");
    expect(second.error).toBe("model failed");
    expect(second.prompt).toBe("Book Desk B tomorrow at 10:00");
    expect(second.bookingsCreated).toBe(1);
    expect(second.bookingIds).toEqual(["booking-1"]);
    expect(
      second.gitRevision === null ||
        /^[0-9a-f]{7,40}(-dirty)?$/.test(second.gitRevision),
    ).toBe(true);
  });

  it("does not write when recording is disabled", () => {
    vi.stubEnv("RECORD_RUNS", "false");
    const directory = mkdtempSync(join(tmpdir(), "rr-measurements-"));
    const filename = join(directory, "runs.jsonl");

    saveMeasurement(record({}), filename);

    expect(existsSync(filename)).toBe(false);
  });

  it("never throws when the evidence file cannot be written", () => {
    vi.stubEnv("RECORD_RUNS", "true");
    const directory = mkdtempSync(join(tmpdir(), "rr-measurements-"));
    const blocker = join(directory, "regular-file");
    writeFileSync(blocker, "not a directory");

    expect(() =>
      saveMeasurement(record({}), join(blocker, "runs.jsonl")),
    ).not.toThrow();
  });
});
