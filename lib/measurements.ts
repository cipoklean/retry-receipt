import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import type { RunResult } from "./types";

export function saveMeasurement(result: RunResult) {
  if (process.env.RECORD_RUNS === "false") return;

  const filename = join(process.cwd(), "artifacts", "runs.jsonl");
  mkdirSync(dirname(filename), { recursive: true });
  appendFileSync(
    filename,
    `${JSON.stringify({
      recordedAt: new Date().toISOString(),
      requestId: result.requestId,
      traceId: result.traceId,
      strategy: result.strategy,
      faultInjected: result.faultInjected,
      model: result.model,
      modelUsed: result.modelUsed,
      latencyMs: result.latencyMs,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      totalTokens: result.totalTokens,
      estimatedCostUsd: result.estimatedCostUsd,
      bookingsCreated: result.bookingsCreated,
      bookingIds: result.bookings.map((booking) => booking.id),
      attempts: result.attempts,
    })}\n`,
  );
}
