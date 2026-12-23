import { join } from "node:path";
import { createBookingStore, type BookingStore } from "./booking-store";
import { createRateLimiter } from "./rate-limit";

const globalForBookings = globalThis as typeof globalThis & {
  __retryReceiptStore?: BookingStore;
};

export function getBookingStore(): BookingStore {
  if (!globalForBookings.__retryReceiptStore) {
    globalForBookings.__retryReceiptStore = createBookingStore(
      process.env.BOOKINGS_DB_PATH ?? join(process.cwd(), "data", "bookings.db"),
    );
  }

  return globalForBookings.__retryReceiptStore;
}

export function estimateCostUsd(
  inputTokens: number | null,
  outputTokens: number | null,
): number | null {
  if (inputTokens === null || outputTokens === null) return null;

  const inputPrice = Number(
    process.env.MODEL_INPUT_PRICE_PER_MILLION ??
      process.env.OPENAI_INPUT_PRICE_PER_MILLION ??
      "0",
  );
  const outputPrice = Number(
    process.env.MODEL_OUTPUT_PRICE_PER_MILLION ??
      process.env.OPENAI_OUTPUT_PRICE_PER_MILLION ??
      "0",
  );

  return (
    (inputTokens / 1_000_000) * inputPrice +
    (outputTokens / 1_000_000) * outputPrice
  );
}

const globalForRunLimiter = globalThis as typeof globalThis & {
  __retryReceiptRunLimiter?: ReturnType<typeof createRateLimiter>;
};

export function positiveInt(value: string | undefined): number | null {
  const n = Number(value);
  return value && Number.isInteger(n) && n > 0 ? n : null;
}

export function getRunLimiter() {
  if (!globalForRunLimiter.__retryReceiptRunLimiter) {
    globalForRunLimiter.__retryReceiptRunLimiter = createRateLimiter({
      perVisitor: positiveInt(process.env.RUN_LIMIT_PER_VISITOR),
      perVisitorWindowMs:
        (positiveInt(process.env.RUN_LIMIT_PER_VISITOR_WINDOW_SECONDS) ?? 600) * 1000,
      global: positiveInt(process.env.RUN_LIMIT_GLOBAL),
      globalWindowMs:
        (positiveInt(process.env.RUN_LIMIT_GLOBAL_WINDOW_SECONDS) ?? 86400) * 1000,
    });
  }

  return globalForRunLimiter.__retryReceiptRunLimiter;
}
