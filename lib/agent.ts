import { createOpenAI } from "@ai-sdk/openai";
import { generateText, stepCountIs, tool, type LanguageModel } from "ai";
import { z } from "zod";
import * as Sentry from "@sentry/nextjs";
import type { BookingStore } from "./booking-store";
import type {
  Attempt,
  ReserveInput,
  ReserveResult,
  RetryStrategy,
  RunOutcome,
} from "./types";
import { runWithRetry } from "./retry";

export type AgentExecution = {
  prompt: string;
  requestId: string;
  strategy: RetryStrategy;
  injectLostAcknowledgement: boolean;
  store: BookingStore;
  attempts: Attempt[];
  model?: LanguageModel;
  now?: Date;
};

export type AgentResult = {
  outcome: RunOutcome;
  result: ReserveResult | null;
  parsed: ReserveInput;
  answer: string;
  model: string;
  modelUsed: boolean;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
};

export function buildInstructions(now: Date): string {
  return `You are a desk-booking agent. Call reserveDesk exactly once for the requested desk and ISO time slot. After a successful tool result, state the receipt, desk, and time in one short sentence. Never invent a receipt. If the desk or the time is missing, ask for it in one short sentence instead of calling the tool. Today's date is ${now.toISOString().slice(0, 10)} (UTC); resolve relative dates such as "today" or "tomorrow" against it and give the slot in UTC.`;
}

function deterministicParse(prompt: string, now: Date): ReserveInput {
  const desk = prompt.match(/desk\s+([a-z0-9-]+)/i)?.[1]?.toUpperCase() ?? "A";
  const time = prompt.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/)?.[0] ?? "10:00";
  const normalizedTime = time.padStart(5, "0");

  let date = prompt.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  if (!date) {
    const requestedDate = new Date(now.getTime());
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
  attempts,
  model: injectedModel,
  now = new Date(),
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
    async (span) => {
      const parsed = deterministicParse(prompt, now);
      let lastResult: ReserveResult | null = null;

      const execute = async (input: ReserveInput) => {
        parsed.desk = input.desk;
        parsed.slot = input.slot;
        const retryResult = await runWithRetry({
          requestId,
          input,
          strategy,
          injectLostAcknowledgement,
          store,
          attempts,
        });
        lastResult = retryResult.result;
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
      const baseURL =
        process.env.SANDBASE_BASE_URL ??
        process.env.OPENAI_BASE_URL ??
        "https://api.sandbase.ai/v1";
      const model =
        injectedModel ??
        (apiKey ? createOpenAI({ apiKey, baseURL }).chat(modelName) : null);
      const modelUsed = model !== null;
      let inputTokens: number | null = null;
      let outputTokens: number | null = null;
      let totalTokens: number | null = null;
      let answer: string;

      if (model) {
        const result = await generateText({
          model,
          instructions: buildInstructions(now),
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
          telemetry: { functionId: "desk-booking-agent" },
        });

        inputTokens = result.usage.inputTokens ?? null;
        outputTokens = result.usage.outputTokens ?? null;
        totalTokens = result.usage.totalTokens ?? null;
        answer = result.text;
      } else {
        const result = await execute(parsed);
        answer = `Booked ${result.desk} at ${result.slot}. Receipt: ${result.receiptId}.`;
      }

      const outcome: RunOutcome = lastResult ? "booked" : "no_booking";
      if (!lastResult) {
        answer =
          answer.trim() ||
          "The model gave no answer and did not call reserveDesk.";
      }
      span.setAttributes({ "booking.outcome": outcome });

      return {
        outcome,
        result: lastResult,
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
