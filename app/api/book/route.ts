import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { runBookingAgent } from "@/lib/agent";
import { estimateCostUsd, getBookingStore } from "@/lib/runtime";
import { saveMeasurement } from "@/lib/measurements";
import type { Attempt, RunResult } from "@/lib/types";

const requestSchema = z.object({
  prompt: z.string().trim().min(3).max(300),
  strategy: z.enum(["naive", "fixed"]).default("fixed"),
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

  const store = getBookingStore();
  const requestId = `REQ-${randomUUID().slice(0, 8).toUpperCase()}`;
  const attempts: Attempt[] = [];
  const startedAt = performance.now();

  Sentry.setConversationId(requestId);
  Sentry.setUser({ id: "demo-desk-operator" });

  const traceId = process.env.SENTRY_DSN
    ? (Sentry.getActiveSpan()?.spanContext().traceId ?? null)
    : null;

  try {
    const agentResult = await runBookingAgent({
      prompt: parsed.data.prompt,
      requestId,
      strategy: parsed.data.strategy,
      injectLostAcknowledgement: parsed.data.injectLostAcknowledgement,
      store,
      attempts,
    });
    const bookings = store.list();
    const result: RunResult = {
      requestId,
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
      { status: 500 },
    );
  }
}

export async function DELETE() {
  getBookingStore().clear();
  return Response.json({ bookings: [] });
}
