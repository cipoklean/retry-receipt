export type RetryStrategy = "naive" | "fixed";

export type Booking = {
  id: string;
  receiptId: string;
  operationId: string;
  desk: string;
  slot: string;
  createdAt: string;
};

export type ReserveInput = {
  desk: string;
  slot: string;
};

export type ReserveResult = {
  receiptId: string;
  bookingId: string;
  operationId: string;
  desk: string;
  slot: string;
  alreadyExisted: boolean;
};

export type Attempt = {
  attempt: number;
  operationId: string;
  outcome: "saved" | "existing" | "lost_acknowledgement";
  receiptId?: string;
  bookingId?: string;
  created: boolean;
};

export type RunOutcome = "booked" | "no_booking";

export type RunResult = {
  requestId: string;
  traceId: string | null;
  strategy: RetryStrategy;
  faultInjected: boolean;
  outcome: RunOutcome;
  model: string;
  modelUsed: boolean;
  answer: string;
  attempts: Attempt[];
  bookingsCreated: number;
  latencyMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  estimatedCostUsd: number | null;
  bookings: Booking[];
};
