import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import type { LanguageModelV4GenerateResult } from "@ai-sdk/provider";
import { buildInstructions, runBookingAgent } from "../lib/agent";
import { createBookingStore, type BookingStore } from "../lib/booking-store";
import type { Attempt, RetryStrategy } from "../lib/types";

const now = new Date("2027-03-04T12:00:00Z");
const slot = "2027-01-15T10:00:00Z";

function usage(input: number, output: number) {
  return {
    inputTokens: {
      total: input,
      noCache: undefined,
      cacheRead: undefined,
      cacheWrite: undefined,
    },
    outputTokens: {
      total: output,
      text: undefined,
      reasoning: undefined,
    },
  };
}

function textResult(
  text: string,
  input: number,
  output: number,
): LanguageModelV4GenerateResult {
  return {
    content: [{ type: "text", text }],
    finishReason: { unified: "stop", raw: undefined },
    usage: usage(input, output),
    warnings: [],
  };
}

function toolResult(
  calls: { toolCallId: string; desk: string }[],
  input: number,
  output: number,
): LanguageModelV4GenerateResult {
  return {
    content: calls.map((call) => ({
      type: "tool-call" as const,
      toolCallId: call.toolCallId,
      toolName: "reserveDesk",
      input: JSON.stringify({ desk: call.desk, slot }),
    })),
    finishReason: { unified: "tool-calls", raw: undefined },
    usage: usage(input, output),
    warnings: [],
  };
}

async function runAgent(
  store: BookingStore,
  attempts: Attempt[],
  model: MockLanguageModelV4,
  strategy: RetryStrategy = "fixed",
) {
  return runBookingAgent({
    prompt: "Book Desk A on 2027-01-15 at 10:00",
    requestId: `REQ-${crypto.randomUUID().slice(0, 8)}`,
    strategy,
    injectLostAcknowledgement: true,
    store,
    attempts,
    model,
    now,
  });
}

describe("booking agent", () => {
  let store: BookingStore;

  beforeEach(() => {
    store = createBookingStore(":memory:");
  });

  afterEach(() => {
    store.close();
    vi.unstubAllEnvs();
  });

  it("puts today's UTC date in the instructions sent to the model", async () => {
    expect(buildInstructions(now)).toContain(
      "Today's date is 2027-03-04 (UTC)",
    );
    const attempts: Attempt[] = [];
    const model = new MockLanguageModelV4({
      doGenerate: textResult("No booking needed.", 1, 1),
    });

    await runAgent(store, attempts, model);

    expect(JSON.stringify(model.doGenerateCalls[0].prompt)).toContain(
      "2027-03-04",
    );
  });

  it("returns a model reply without a tool call as no_booking", async () => {
    const attempts: Attempt[] = [];
    const model = new MockLanguageModelV4({
      doGenerate: textResult("Which date should I use?", 10, 5),
    });

    const result = await runAgent(store, attempts, model);

    expect(result.outcome).toBe("no_booking");
    expect(result.answer).toBe("Which date should I use?");
    expect(attempts).toEqual([]);
    expect(store.list()).toEqual([]);
    expect(result.modelUsed).toBe(true);
    expect(result.inputTokens).toBe(10);
    expect(result.outputTokens).toBe(5);
    expect(result.totalTokens).toBe(15);
  });

  it("runs the tool and accumulates tokens across model steps", async () => {
    const attempts: Attempt[] = [];
    const model = new MockLanguageModelV4({
      doGenerate: [
        toolResult([{ toolCallId: "call-1", desk: "Desk A" }], 20, 7),
        textResult("Booked.", 30, 3),
      ],
    });

    const result = await runAgent(store, attempts, model, "naive");

    expect(result.outcome).toBe("booked");
    expect(attempts.map((attempt) => attempt.outcome)).toEqual([
      "lost_acknowledgement",
      "saved",
    ]);
    expect(attempts.map((attempt) => attempt.created)).toEqual([true, true]);
    expect(store.list()).toHaveLength(2);
    expect(result.inputTokens).toBe(50);
    expect(result.outputTokens).toBe(10);
    expect(result.totalTokens).toBe(60);
    expect(result.answer).toBe("Booked.");
  });

  it("counts every write when one step has two tool calls", async () => {
    async function doubleToolRun(strategy: RetryStrategy) {
      const attempts: Attempt[] = [];
      const model = new MockLanguageModelV4({
        doGenerate: [
          toolResult(
            [
              { toolCallId: "call-a", desk: "Desk A" },
              { toolCallId: "call-b", desk: "Desk B" },
            ],
            20,
            7,
          ),
          textResult("Booked.", 30, 3),
        ],
      });
      const result = await runAgent(store, attempts, model, strategy);
      return { attempts, result };
    }

    const naive = await doubleToolRun("naive");
    expect(naive.attempts).toHaveLength(4);
    expect(naive.attempts.filter((attempt) => attempt.created)).toHaveLength(4);
    expect(store.list()).toHaveLength(4);

    store.clear();
    const fixed = await doubleToolRun("fixed");
    expect(fixed.attempts.filter((attempt) => attempt.created)).toHaveLength(1);
    expect(store.list()).toHaveLength(1);
  });

  it("uses the deterministic parser with the supplied date when no model exists", async () => {
    vi.stubEnv("SANDBASE_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    const attempts: Attempt[] = [];

    const result = await runBookingAgent({
      prompt: "Book Desk A tomorrow at 10:00",
      requestId: "REQ-DETERMINISTIC",
      strategy: "fixed",
      injectLostAcknowledgement: false,
      store,
      attempts,
      now,
    });

    expect(result.outcome).toBe("booked");
    expect(result.modelUsed).toBe(false);
    expect(result.model).toBe("deterministic-parser");
    expect(result.inputTokens).toBeNull();
    expect(result.outputTokens).toBeNull();
    expect(result.totalTokens).toBeNull();
    expect(store.list()[0].slot).toBe("2027-03-05T10:00:00Z");
  });
});
