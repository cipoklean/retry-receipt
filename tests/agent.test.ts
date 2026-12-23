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

const CONV = "CONV-0123456789ABCDEF";

async function runAgent(
  store: BookingStore,
  attempts: Attempt[],
  model: MockLanguageModelV4,
  strategy: RetryStrategy = "fixed",
  options: { replyFrom?: "model" | "receipt"; timeoutMs?: number; conversationId?: string } = {},
) {
  return runBookingAgent({
    prompt: "Book Desk A on 2027-01-15 at 10:00",
    requestId: `REQ-${crypto.randomUUID().slice(0, 8)}`,
    conversationId: CONV,
    strategy,
    injectLostAcknowledgement: true,
    store,
    attempts,
    model,
    now,
    ...options,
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
    expect(store.list(CONV)).toEqual([]);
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
    expect(store.list(CONV)).toHaveLength(2);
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
    expect(store.list(CONV)).toHaveLength(4);

    store.clear(CONV);
    const fixed = await doubleToolRun("fixed");
    expect(fixed.attempts.filter((attempt) => attempt.created)).toHaveLength(1);
    expect(store.list(CONV)).toHaveLength(1);
  });

  it("uses the deterministic parser with the supplied date when no model exists", async () => {
    vi.stubEnv("SANDBASE_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    const attempts: Attempt[] = [];

    const result = await runBookingAgent({
      prompt: "Book Desk A tomorrow at 10:00",
      requestId: "REQ-DETERMINISTIC",
      conversationId: CONV,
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
    expect(store.list(CONV)[0].slot).toBe("2027-03-05T10:00:00Z");
  });
});

describe("reply from the receipt and recovery", () => {
  let store: BookingStore;

  beforeEach(() => {
    store = createBookingStore(":memory:");
  });

  afterEach(() => {
    store.close();
    vi.unstubAllEnvs();
  });

  it("replyFrom receipt stops after one model call with the receipt answer", async () => {
    const attempts: Attempt[] = [];
    const model = new MockLanguageModelV4({
      doGenerate: [
        toolResult([{ toolCallId: "call-1", desk: "Desk A" }], 20, 7),
        textResult("This text must never be used.", 30, 3),
      ],
    });

    const result = await runAgent(store, attempts, model, "fixed", { replyFrom: "receipt" });

    expect(model.doGenerateCalls).toHaveLength(1);
    expect(result.outcome).toBe("booked");
    const receiptId = store.list(CONV)[0].receiptId;
    expect(result.answer).toBe(`Booked Desk A at ${slot}. Receipt: ${receiptId}.`);
    expect(result.answerSource).toBe("receipt");
    expect(result.modelCalls).toBe(1);
    expect(result.answerReceiptVerified).toBe(true);
    expect(result.rowsForIntent).toBe(1);
    expect(result.commitToReplyMs).not.toBeNull();
  });

  it("replyFrom model uses two calls and is unverified without a cited receipt", async () => {
    const attempts: Attempt[] = [];
    const model = new MockLanguageModelV4({
      doGenerate: [
        toolResult([{ toolCallId: "call-1", desk: "Desk A" }], 20, 7),
        textResult("Booked.", 30, 3),
      ],
    });

    const result = await runAgent(store, attempts, model, "fixed", { replyFrom: "model" });

    expect(model.doGenerateCalls).toHaveLength(2);
    expect(result.answerSource).toBe("model");
    expect(result.modelCalls).toBe(2);
    expect(result.answerReceiptVerified).toBe(false);
  });

  it("recovers from the receipt when the model throws after the booking", async () => {
    const attempts: Attempt[] = [];
    let call = 0;
    const model = new MockLanguageModelV4({
      doGenerate: () => {
        call += 1;
        if (call === 1) {
          return Promise.resolve(toolResult([{ toolCallId: "call-1", desk: "Desk A" }], 20, 7));
        }
        return Promise.reject(new Error("provider exploded"));
      },
    });

    const result = await runAgent(store, attempts, model, "intent", {
      conversationId: "CONV-0123456789ABCDEF",
    });

    expect(result.outcome).toBe("booked");
    expect(result.answerSource).toBe("receipt");
    expect(result.rowsForIntent).toBe(1);
    expect(result.modelCalls).toBe(1);
    expect(result.inputTokens).toBe(20);
    expect(result.outputTokens).toBe(7);
    expect(result.totalTokens).toBe(27);
    expect(store.list(CONV)).toHaveLength(1);
    expect(result.answer).toContain(store.list(CONV)[0].receiptId);
  });

  it("rejects when the model throws before any booking", async () => {
    const attempts: Attempt[] = [];
    const model = new MockLanguageModelV4({
      doGenerate: () => Promise.reject(new Error("provider exploded")),
    });

    await expect(runAgent(store, attempts, model)).rejects.toThrow("provider exploded");
    expect(store.list(CONV)).toEqual([]);
  });

  it("recovers within the run when the first slot is invalid", async () => {
    const attempts: Attempt[] = [];
    let call = 0;
    const model = new MockLanguageModelV4({
      doGenerate: () => {
        call += 1;
        if (call === 1) {
          return Promise.resolve({
            content: [{
              type: "tool-call" as const,
              toolCallId: "call-bad",
              toolName: "reserveDesk",
              input: JSON.stringify({ desk: "Desk A", slot: "not a date" }),
            }],
            finishReason: { unified: "tool-calls" as const, raw: undefined },
            usage: usage(20, 7),
            warnings: [],
          });
        }
        return Promise.resolve(toolResult([{ toolCallId: "call-good", desk: "Desk A" }], 30, 3));
      },
    });

    const result = await runAgent(store, attempts, model, "fixed", { replyFrom: "receipt" });

    expect(result.outcome).toBe("booked");
    expect(store.list(CONV)).toHaveLength(1);
    expect(store.list(CONV)[0].slot).toBe(slot);
    expect(result.answerSource).toBe("receipt");
  });

  it("throws RunDeadlineError when the deadline fires before any booking", async () => {
    const attempts: Attempt[] = [];
    const model = new MockLanguageModelV4({
      doGenerate: (options: { abortSignal?: AbortSignal }) =>
        new Promise((_, reject) => {
          options.abortSignal?.addEventListener("abort", () => reject(options.abortSignal?.reason), { once: true });
        }),
    });

    await expect(
      runAgent(store, attempts, model, "fixed", { timeoutMs: 500 }),
    ).rejects.toThrow("The model did not finish within 1 s. Nothing was booked.");
    expect(store.list(CONV)).toEqual([]);
  });
});

describe("deterministic parser dates", () => {
  let store: BookingStore;

  beforeEach(() => {
    store = createBookingStore(":memory:");
    vi.stubEnv("SANDBASE_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
  });

  afterEach(() => {
    store.close();
    vi.unstubAllEnvs();
  });

  async function parseDate(prompt: string) {
    const attempts: Attempt[] = [];
    await runBookingAgent({
      prompt,
      requestId: `REQ-${crypto.randomUUID().slice(0, 8)}`,
      conversationId: CONV,
      strategy: "fixed",
      injectLostAcknowledgement: false,
      store,
      attempts,
      now,
    });
    return store.list(CONV).at(-1)?.slot;
  }

  it("books today for today, tomorrow for tomorrow and by default", async () => {
    expect(await parseDate("Book Desk A today at 10:00")).toBe("2027-03-04T10:00:00Z");
    expect(await parseDate("Book Desk A tomorrow at 10:00")).toBe("2027-03-05T10:00:00Z");
    expect(await parseDate("Book Desk A at 10:00")).toBe("2027-03-05T10:00:00Z");
  });
});
