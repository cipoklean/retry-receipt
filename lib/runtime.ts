import { join } from "node:path";
import { createBookingStore, type BookingStore } from "./booking-store";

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
    process.env.OPENAI_INPUT_PRICE_PER_MILLION ?? "0.40",
  );
  const outputPrice = Number(
    process.env.OPENAI_OUTPUT_PRICE_PER_MILLION ?? "1.60",
  );

  return (
    (inputTokens / 1_000_000) * inputPrice +
    (outputTokens / 1_000_000) * outputPrice
  );
}
