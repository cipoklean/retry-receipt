import { createOpenAI } from "@ai-sdk/openai";
import { generateText, stepCountIs, tool, type LanguageModel } from "ai";
import { z } from "zod";
import * as Sentry from "@sentry/nextjs";
import { performance } from "node:perf_hooks";
import type { BookingStore } from "./booking-store";
import type {
  Attempt,
  ReplyFrom,
  ReserveInput,
  ReserveResult,
  RetryStrategy,
  RunOutcome,
} from "./types";
import { runWithRetry } from "./retry";
import { normalizeReserveInput } from "./intent";

export class RunDeadlineError extends Error {
  constructor(seconds: number) {
    super(`The model did not finish within ${seconds} s. Nothing was booked.`);
    this.name = "RunDeadlineError";
  }
}

export type AgentExecution = {
  prompt: string;
  requestId: string;
  conversationId?: string;
  replyFrom?: ReplyFrom;
  timeoutMs?: number;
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
  answerSource: ReplyFrom;
  model: string;
  modelUsed: boolean;
  modelCalls: number | null;
  rowsForIntent: number | null;
  commitToReplyMs: number | null;
  answerReceiptVerified: boolean | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
};

export function buildInstructions(now: Date): string {
  return `You are a desk-booking agent. Call reserveDesk exactly once for the requested desk and ISO time slot. After a successful tool result, state the receipt, desk, and time in one short sentence. Never invent a receipt. If the desk or the time is missing, ask for it in one short sentence instead of calling the tool. Today's date is ${now.toISOString().slice(0, 10)} (UTC); resolve relative dates such as "today" or "tomorrow" against it and give the slot in UTC.`;
}

function receiptAnswer(result: {
  receiptId: string;
  desk: string;
  slot: string;
}): string {
  return `Booked ${result.desk} at ${result.slot}. Receipt: ${result.receiptId}.`;
}

function deterministicParse(prompt: string, now: Date): ReserveInput {
  const desk = prompt.match(/desk\s+([a-z0-9-]+)/i)?.[1]?.toUpperCase() ?? "A";
  const time = prompt.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/)?.[0] ?? "10:00";
  const normalizedTime = time.padStart(5, "0");

  let date = prompt.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  if (!date) {
    const dayOffset = /\btoday\b/i.test(prompt) && !/tomorrow/i.test(prompt) ? 0 : 1;
    const requestedDate = new Date(now.getTime());
    requestedDate.setUTCDate(requestedDate.getUTCDate() + dayOffset);
    date = requestedDate.toISOString().slice(0, 10);
  }

  return {
    desk: `Desk ${desk.replace(/^DESK\s+/i, "")}`,
    slot: `${date}T${normalizedTime}:00Z`,
  };
}

function isDeadlineError(error: unknown): boolean {
  let current: unknown = error;
  while (current instanceof Error) {
    if (current.name === "TimeoutError") return true;
    current = current.cause;
  }
  return false;
}

function verifyAnswerReceipt(answer: string, receiptId: string): boolean {
  if (!answer.includes(receiptId)) return false;
  return !/BK-[0-9A-F]{8}/.test(answer.replaceAll(receiptId, ""));
}

export async function runBookingAgent({
  prompt,
  requestId,
  conversationId,
  replyFrom = "model",
  timeoutMs = 120_000,
  strategy,
  injectLostAcknowledgement,
  store,
  attempts,
  model: injectedModel,
  now = new Date(),
}: AgentExecution): Promise<AgentResult> {
  const conversation = conversationId ?? requestId;

  return Sentry.startSpan(
    {
      name: "booking harness",
      op: "booking.harness",
      attributes: {
        "booking.request_id": requestId,
        "booking.conversation_id": conversation,
        "booking.retry_strategy": strategy,
        "booking.reply_from": replyFrom,
        "booking.fault_injected": injectLostAcknowledgement,
      },
    },
    async (span) => {
      const parsed = deterministicParse(prompt, now);
      const state: {
        lastResult: ReserveResult | null;
        commitEndedAt: number | null;
      } = { lastResult: null, commitEndedAt: null };

      const execute = async (input: ReserveInput) => {
        const normalized = normalizeReserveInput(input);
        parsed.desk = normalized.desk;
        parsed.slot = normalized.slot;
        const retryResult = await runWithRetry({
          requestId,
          conversationId: conversation,
          input: normalized,
          strategy,
          injectLostAcknowledgement,
          store,
          attempts,
        });
        state.lastResult = retryResult.result;
        state.commitEndedAt = performance.now();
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
      let modelCalls: number | null = null;
      let answerSource: ReplyFrom = "receipt";
      let answer: string;
      const stepUsage = {
        count: 0,
        input: 0,
        output: 0,
        total: 0,
        hasInput: false,
        hasOutput: false,
        hasTotal: false,
      };

      if (model) {
        try {
          const result = await generateText({
            model,
            instructions: buildInstructions(now),
            prompt,
            timeout: timeoutMs,
            onStepEnd: (step) => {
              stepUsage.count += 1;
              if (step.usage.inputTokens != null) {
                stepUsage.input += step.usage.inputTokens;
                stepUsage.hasInput = true;
              }
              if (step.usage.outputTokens != null) {
                stepUsage.output += step.usage.outputTokens;
                stepUsage.hasOutput = true;
              }
              if (step.usage.totalTokens != null) {
                stepUsage.total += step.usage.totalTokens;
                stepUsage.hasTotal = true;
              }
            },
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
            stopWhen: [
              stepCountIs(3),
              () => replyFrom === "receipt" && state.lastResult !== null,
            ],
            telemetry: { functionId: "desk-booking-agent" },
          });

          inputTokens = result.usage.inputTokens ?? null;
          outputTokens = result.usage.outputTokens ?? null;
          totalTokens = result.usage.totalTokens ?? null;
          modelCalls = result.steps.length;
          if (replyFrom === "receipt" && state.lastResult) {
            answerSource = "receipt";
            answer = receiptAnswer(state.lastResult);
          } else {
            answerSource = "model";
            answer = result.text;
          }
        } catch (error) {
          if (state.lastResult) {
            Sentry.captureException(error);
            answerSource = "receipt";
            answer = receiptAnswer(state.lastResult);
            modelCalls = stepUsage.count > 0 ? stepUsage.count : null;
            inputTokens = stepUsage.hasInput ? stepUsage.input : null;
            outputTokens = stepUsage.hasOutput ? stepUsage.output : null;
            totalTokens = stepUsage.hasTotal ? stepUsage.total : null;
          } else if (isDeadlineError(error)) {
            throw new RunDeadlineError(Math.round(timeoutMs / 1000));
          } else {
            throw error;
          }
        }
      } else {
        answer = receiptAnswer(await execute(parsed));
        modelCalls = 0;
      }

      const answerReadyAt = performance.now();
      const outcome: RunOutcome = state.lastResult ? "booked" : "no_booking";
      if (!state.lastResult) {
        answer =
          answer.trim() ||
          "The model gave no answer and did not call reserveDesk.";
      }

      const rowsWritten = attempts.filter((attempt) => attempt.created).length;
      const rowsForIntent = state.lastResult
        ? store.countForIntent(conversation, parsed.desk, parsed.slot)
        : null;
      const commitToReplyMs =
        state.lastResult && state.commitEndedAt !== null
          ? Math.round(answerReadyAt - state.commitEndedAt)
          : null;
      const answerReceiptVerified = state.lastResult
        ? verifyAnswerReceipt(answer, state.lastResult.receiptId)
        : null;

      const attributes: Record<string, string | number | boolean> = {
        "booking.outcome": outcome,
        "booking.answer_source": answerSource,
        "booking.rows_written": rowsWritten,
      };
      if (rowsForIntent !== null) attributes["booking.rows_for_intent"] = rowsForIntent;
      if (commitToReplyMs !== null) attributes["booking.commit_to_reply_ms"] = commitToReplyMs;
      if (answerReceiptVerified !== null) attributes["booking.answer_receipt_verified"] = answerReceiptVerified;
      span.setAttributes(attributes);

      return {
        outcome,
        result: state.lastResult,
        parsed,
        answer,
        answerSource,
        model: modelUsed ? modelName : "deterministic-parser",
        modelUsed,
        modelCalls,
        rowsForIntent,
        commitToReplyMs,
        answerReceiptVerified,
        inputTokens,
        outputTokens,
        totalTokens,
      };
    },
  );
}
