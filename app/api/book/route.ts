import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { runBookingAgent } from "@/lib/agent";
import { estimateCostUsd, getBookingStore } from "@/lib/runtime";
import { saveMeasurement } from "@/lib/measurements";
import type { RunResult } from "@/lib/types";

const requestSchema = z.object({
  prompt: z.string().trim().min(3).max(300),
  strategy: z.enum(["naive", "fixed"]).default("fixed"),
  injectLostAcknowledgement: z.boolean().default(true),
});

export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json());
  if (!parsed.success) {
    return Response.json(
      { error: "Enter a valid booking request." },
      { status: 400 },
    );
  }

  const store = getBookingStore();
  const requestId = `REQ-${randomUUID().slice(0, 8).toUpperCase()}`;
  const existingIds = new Set(store.list().map((booking) => booking.id));
  const startedAt = performance.now();
  let traceId: string | null = null;

  Sentry.setConversationId(requestId);
  Sentry.setUser({ id: "demo-desk-operator" });

  try {
    const agentResult = await Sentry.startSpan(
      {
        name: "POST /api/book",
        op: "http.server",
        attributes: {
          "booking.request_id": requestId,
          "booking.retry_strategy": parsed.data.strategy,
        },
      },
      async (span) => {
        if (process.env.SENTRY_DSN) {
          traceId = span.spanContext().traceId;
        }

        return runBookingAgent({
          prompt: parsed.data.prompt,
          requestId,
          strategy: parsed.data.strategy,
          injectLostAcknowledgement: parsed.data.injectLostAcknowledgement,
          store,
        });
      },
    );
    const bookings = store.list();
    const result: RunResult = {
      requestId,
      traceId,
      strategy: parsed.data.strategy,
      faultInjected: parsed.data.injectLostAcknowledgement,
      model: agentResult.model,
      modelUsed: agentResult.modelUsed,
      answer: agentResult.answer,
      attempts: agentResult.attempts,
      bookingsCreated: bookings.filter(
        (booking) => !existingIds.has(booking.id),
      ).length,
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

    saveMeasurement(result);
    return Response.json(result);
  } catch (error) {
    Sentry.captureException(error);
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "The booking run failed.",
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
