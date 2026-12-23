import { randomUUID } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import type { BookingStore } from "./booking-store";
import type { Attempt, ReserveInput, ReserveResult, RetryStrategy } from "./types";
import { intentOperationId } from "./intent";

export class LostAcknowledgementError extends Error {
  constructor() {
    super("The booking was committed, but its acknowledgement was lost.");
    this.name = "LostAcknowledgementError";
  }
}

export type RetryExecution = {
  requestId: string;
  conversationId?: string;
  input: ReserveInput;
  strategy: RetryStrategy;
  injectLostAcknowledgement: boolean;
  store: BookingStore;
  attempts?: Attempt[];
};

export type RetryResult = {
  result: ReserveResult;
  attempts: Attempt[];
};

function operationIdForAttempt(
  strategy: RetryStrategy,
  requestId: string,
  conversationId: string,
  input: ReserveInput,
): string {
  if (strategy === "intent") return intentOperationId(conversationId, input);
  // The naive harness treats the retry as a new logical operation.
  return strategy === "fixed" ? requestId : `attempt-${randomUUID()}`;
}

export async function runWithRetry({
  requestId,
  conversationId,
  input,
  strategy,
  injectLostAcknowledgement,
  store,
  attempts: collector,
}: RetryExecution): Promise<RetryResult> {
  const attempts = collector ?? [];
  const conversation = conversationId ?? requestId;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const operationId = operationIdForAttempt(
      strategy,
      requestId,
      conversation,
      input,
    );
    let committedResult: ReserveResult | undefined;

    try {
      const result = await Sentry.startSpan(
        {
          name: `reserveDesk attempt ${attempt}`,
          op: "booking.retry",
          attributes: {
            "booking.request_id": requestId,
            "booking.operation_id": operationId,
            "booking.attempt": attempt,
            "booking.retry_strategy": strategy,
            "booking.fault_injected": injectLostAcknowledgement,
          },
        },
        async () => {
          const reserved = store.reserve(input, operationId, conversation);
          committedResult = reserved;

          if (attempt === 1 && injectLostAcknowledgement) {
            const attemptSpan = Sentry.getActiveSpan();
            attemptSpan?.setStatus({
              code: 2,
              message: "deadline_exceeded",
            });
            attemptSpan?.setAttributes({
              "booking.result": "lost_acknowledgement",
              "booking.receipt_id": reserved.receiptId,
            });
            throw new LostAcknowledgementError();
          }

          return reserved;
        },
      );

      attempts.push({
        attempt,
        operationId,
        outcome: result.alreadyExisted ? "existing" : "saved",
        receiptId: result.receiptId,
        bookingId: result.bookingId,
        created: !result.alreadyExisted,
      });

      return { result, attempts };
    } catch (error) {
      const isLostAcknowledgement = error instanceof LostAcknowledgementError;
      const canRetry = isLostAcknowledgement && attempt === 1;

      if (!canRetry) {
        throw error;
      }

      attempts.push({
        attempt,
        operationId,
        outcome: "lost_acknowledgement",
        receiptId: committedResult?.receiptId,
        bookingId: committedResult?.bookingId,
        created: committedResult ? !committedResult.alreadyExisted : false,
      });
    }
  }

  throw new Error("Retry loop exited without a result.");
}
