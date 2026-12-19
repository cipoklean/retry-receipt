import { createOpenAI } from "@ai-sdk/openai";
import { generateText, stepCountIs, tool } from "ai";
import { z } from "zod";
import * as Sentry from "@sentry/nextjs";
import type { BookingStore } from "./booking-store";
import type { ReserveInput, RetryStrategy } from "./types";
import { runWithRetry, type RetryResult } from "./retry";

export type AgentExecution = {
  prompt: string;
  requestId: string;
  strategy: RetryStrategy;
  injectLostAcknowledgement: boolean;
  store: BookingStore;
};

export type AgentResult = RetryResult & {
  parsed: ReserveInput;
  answer: string;
  model: string;
  modelUsed: boolean;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
};

function deterministicParse(prompt: string): ReserveInput {
  const desk = prompt.match(/desk\s+([a-z0-9-]+)/i)?.[1]?.toUpperCase() ?? "A";
  const time = prompt.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/)?.[0] ?? "10:00";
  const normalizedTime = time.padStart(5, "0");

  let date = prompt.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  if (!date) {
    const requestedDate = new Date();
    if (/tomorrow/i.test(prompt)) {
      requestedDate.setUTCDate(requestedDate.getUTCDate() + 1);
    } else {
      requestedDate.setUTCDate(requestedDate.getUTCDate() + 1);
    }
    date = requestedDate.toISOString().slice(0, 10);
  }

  return {
    desk: `Desk ${desk.replace(/^DESK\s+/i, "")}`,
    slot: `${date}T${normalizedTime}:00Z`,
  };
}

export async function runBookingAgent({
  prompt,
  requestId,
  strategy,
  injectLostAcknowledgement,
  store,
}: AgentExecution): Promise<AgentResult> {
  return Sentry.startSpan(
    {
      name: "booking harness",
      op: "booking.harness",
      attributes: {
        "booking.request_id": requestId,
        "booking.retry_strategy": strategy,
        "booking.fault_injected": injectLostAcknowledgement,
      },
    },
    async () => {
      const parsed = deterministicParse(prompt);
      let retryResult: RetryResult | null = null;

      const execute = async (input: ReserveInput) => {
        parsed.desk = input.desk;
        parsed.slot = input.slot;
        retryResult = await runWithRetry({
          requestId,
          input,
          strategy,
          injectLostAcknowledgement,
          store,
        });
        return {
          receiptId: retryResult.result.receiptId,
          desk: retryResult.result.desk,
          slot: retryResult.result.slot,
        };
      };

      const modelName =
        process.env.SANDBASE_MODEL ??
        process.env.OPENAI_MODEL ??
        "deepseek/deepseek-v4.1-flash:free";
      const apiKey = process.env.SANDBASE_API_KEY ?? process.env.OPENAI_API_KEY;
      const modelUsed = Boolean(apiKey);
      let inputTokens: number | null = null;
      let outputTokens: number | null = null;
      let totalTokens: number | null = null;
      let answer: string;

      if (modelUsed) {
        const openai = createOpenAI({
          apiKey,
          baseURL:
            process.env.SANDBASE_BASE_URL ??
            process.env.OPENAI_BASE_URL ??
            "https://api.sandbase.ai/v1",
        });
        const result = await generateText({
          model: openai.chat(modelName),
          instructions:
            "You are a desk-booking agent. Call reserveDesk exactly once for the requested desk and ISO time slot. After a successful tool result, state the receipt, desk, and time in one short sentence. Never invent a receipt.",
          prompt,
          tools: {
            reserveDesk: tool({
              description: "Reserve a desk for a specific ISO time slot.",
              inputSchema: z.object({
                desk: z.string().describe("Desk label, for example Desk A"),
                slot: z.string().describe("ISO date and time, for example 2027-01-15T10:00:00Z"),
              }),
              execute,
            }),
          },
          stopWhen: stepCountIs(3),
        });

        inputTokens = result.usage.inputTokens ?? null;
        outputTokens = result.usage.outputTokens ?? null;
        totalTokens = result.usage.totalTokens ?? null;
        answer = result.text;
      } else {
        const result = await execute(parsed);
        answer = `Booked ${result.desk} at ${result.slot}. Receipt: ${result.receiptId}.`;
      }

      if (!retryResult) {
        throw new Error(
          "The model did not call reserveDesk; no booking was made.",
        );
      }

      const completed: RetryResult = retryResult;

      return {
        ...completed,
        parsed,
        answer,
        model: modelUsed ? modelName : "deterministic-parser",
        modelUsed,
        inputTokens,
        outputTokens,
        totalTokens,
      };
    },
  );
}
