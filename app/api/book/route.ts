import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { RunDeadlineError, runBookingAgent } from "@/lib/agent";
import { estimateCostUsd, getBookingStore, getRunLimiter, positiveInt } from "@/lib/runtime";
import { saveMeasurement } from "@/lib/measurements";
import type { Attempt, RunResult } from "@/lib/types";

const requestSchema = z.object({
  prompt: z.string().trim().min(3).max(300),
  strategy: z.enum(["naive", "fixed", "intent"]).default("fixed"),
  replyFrom: z.enum(["model", "receipt"]).default("model"),
  conversationId: z
    .string()
    .regex(/^CONV-[0-9A-F]{16}$/)
    .optional(),
  injectLostAcknowledgement: z.boolean().default(true),
});

export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: "Enter a valid booking request." },
      { status: 400 },
    );
  }

  const visitorKey =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const limit = getRunLimiter().check(visitorKey);
  if (!limit.ok) {
    const minutes = Math.ceil(limit.retryAfterSeconds / 60);
    const error =
      limit.scope === "visitor"
        ? `Run limit reached for this visitor. Try again in about ${minutes} min.`
        : `The hosted lab has reached its run limit. Try again in about ${minutes} min.`;
    return Response.json(
      { error },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const store = getBookingStore();
  const requestId = `REQ-${randomUUID().slice(0, 8).toUpperCase()}`;
  const attempts: Attempt[] = [];
  const startedAt = performance.now();

  const conversationId = parsed.data.conversationId ?? requestId;
  const timeoutMs = (positiveInt(process.env.RUN_TIMEOUT_SECONDS) ?? 120) * 1000;

  Sentry.setConversationId(conversationId);
  Sentry.setUser({ id: "demo-desk-operator" });

  const traceId = process.env.SENTRY_DSN
    ? (Sentry.getActiveSpan()?.spanContext().traceId ?? null)
    : null;

  try {
    const agentResult = await runBookingAgent({
      prompt: parsed.data.prompt,
      requestId,
      conversationId,
      replyFrom: parsed.data.replyFrom,
      timeoutMs,
      strategy: parsed.data.strategy,
      injectLostAcknowledgement: parsed.data.injectLostAcknowledgement,
      store,
      attempts,
    });
    const bookings = store.list();
    const result: RunResult = {
      requestId,
      conversationId,
      replyFrom: parsed.data.replyFrom,
      answerSource: agentResult.answerSource,
      rowsForIntent: agentResult.rowsForIntent,
      modelCalls: agentResult.modelCalls,
      commitToReplyMs: agentResult.commitToReplyMs,
      answerReceiptVerified: agentResult.answerReceiptVerified,
      traceId,
      strategy: parsed.data.strategy,
      faultInjected: parsed.data.injectLostAcknowledgement,
      outcome: agentResult.outcome,
      model: agentResult.model,
      modelUsed: agentResult.modelUsed,
      answer: agentResult.answer,
      attempts,
      bookingsCreated: attempts.filter((attempt) => attempt.created).length,
      latencyMs: Math.round(performance.now() - startedAt),
      inputTokens: agentResult.inputTokens,
      outputTokens: agentResult.outputTokens,
      totalTokens: agentResult.totalTokens,
      estimatedCostUsd: estimateCostUsd(
        agentResult.inputTokens,
        agentResult.outputTokens,
      ),
      bookings,
    };

    saveMeasurement({ status: "ok", prompt: parsed.data.prompt, ...result });
    return Response.json(result);
  } catch (error) {
    Sentry.captureException(error);
    const message =
      error instanceof Error ? error.message : "The booking run failed.";
    saveMeasurement({
      status: "error",
      error: message,
      prompt: parsed.data.prompt,
      requestId,
      conversationId,
      replyFrom: parsed.data.replyFrom,
      traceId,
      strategy: parsed.data.strategy,
      faultInjected: parsed.data.injectLostAcknowledgement,
      latencyMs: Math.round(performance.now() - startedAt),
      attempts,
      bookingsCreated: attempts.filter((attempt) => attempt.created).length,
    });
    return Response.json(
      {
        error: message,
        requestId,
        traceId,
      },
      { status: error instanceof RunDeadlineError ? 504 : 500 },
    );
  }
}

export async function DELETE() {
  getBookingStore().clear();
  return Response.json({ bookings: [] });
}
