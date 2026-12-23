import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import * as Sentry from "@sentry/nextjs";
import type {
  Attempt,
  ReplyFrom,
  RetryStrategy,
  RunOutcome,
} from "./types";

export type RunRecord = {
  status: "ok" | "error";
  error?: string;
  prompt: string;
  requestId: string;
  conversationId?: string;
  replyFrom?: ReplyFrom;
  answerSource?: ReplyFrom;
  rowsForIntent?: number | null;
  modelCalls?: number | null;
  commitToReplyMs?: number | null;
  answerReceiptVerified?: boolean | null;
  traceId: string | null;
  strategy: RetryStrategy;
  faultInjected: boolean;
  latencyMs: number;
  attempts: Attempt[];
  bookingsCreated: number;
  outcome?: RunOutcome;
  model?: string;
  modelUsed?: boolean;
  inputTokens?: number | null;
  outputTokens?: number | null;
  totalTokens?: number | null;
  estimatedCostUsd?: number | null;
};

function currentGitRevision(): string | null {
  const options = {
    cwd: process.cwd(),
    encoding: "utf8" as const,
    stdio: ["ignore", "pipe", "ignore"] as ["ignore", "pipe", "ignore"],
  };

  try {
    const revision = execFileSync(
      "git",
      ["rev-parse", "--short", "HEAD"],
      options,
    ).trim();
    const dirty = execFileSync("git", ["status", "--porcelain"], options);
    return `${revision}${dirty ? "-dirty" : ""}`;
  } catch {
    return null;
  }
}

export function saveMeasurement(
  run: RunRecord,
  filename = join(process.cwd(), "artifacts", "runs.jsonl"),
) {
  if (process.env.RECORD_RUNS === "false") return;

  try {
    const bookingIds = [
      ...new Set(
        run.attempts
          .filter((attempt) => attempt.created && attempt.bookingId)
          .map((attempt) => attempt.bookingId as string),
      ),
    ];
    const row = {
      recordedAt: new Date().toISOString(),
      gitRevision: currentGitRevision(),
      status: run.status,
      ...(run.error !== undefined ? { error: run.error } : {}),
      requestId: run.requestId,
      conversationId: run.conversationId ?? null,
      replyFrom: run.replyFrom ?? null,
      answerSource: run.answerSource ?? null,
      rowsForIntent: run.rowsForIntent ?? null,
      modelCalls: run.modelCalls ?? null,
      commitToReplyMs: run.commitToReplyMs ?? null,
      answerReceiptVerified: run.answerReceiptVerified ?? null,
      traceId: run.traceId ?? null,
      prompt: run.prompt,
      strategy: run.strategy,
      faultInjected: run.faultInjected,
      outcome: run.outcome ?? null,
      model: run.model ?? null,
      modelUsed: run.modelUsed ?? null,
      latencyMs: run.latencyMs,
      inputTokens: run.inputTokens ?? null,
      outputTokens: run.outputTokens ?? null,
      totalTokens: run.totalTokens ?? null,
      estimatedCostUsd: run.estimatedCostUsd ?? null,
      bookingsCreated: run.bookingsCreated,
      bookingIds,
      attempts: run.attempts,
    };

    mkdirSync(dirname(filename), { recursive: true });
    appendFileSync(filename, `${JSON.stringify(row)}\n`);
  } catch (error) {
    Sentry.captureException(error);
  }
}
