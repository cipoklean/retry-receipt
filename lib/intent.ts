import { createHash } from "node:crypto";
import { z } from "zod";
import type { ReserveInput } from "./types";

const slotSchema = z.iso.datetime({ offset: true, local: true });

export const conversationIdSchema = z.string().regex(/^CONV-[0-9A-F]{16}$/);

export function normalizeReserveInput(input: ReserveInput): ReserveInput {
  const deskCore = input.desk.trim().replace(/^desk\s+/i, "").trim();
  if (deskCore === "") {
    throw new Error("desk must name a desk, for example Desk A");
  }
  const desk = `Desk ${deskCore.toUpperCase()}`;

  const rawSlot = input.slot.trim();
  if (!slotSchema.safeParse(rawSlot).success) {
    throw new Error(
      "slot must be an ISO date and time, for example 2027-01-15T10:00:00Z",
    );
  }
  const withZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(rawSlot)
    ? rawSlot
    : `${rawSlot}Z`;
  const ms = Date.parse(withZone);
  if (Number.isNaN(ms)) {
    throw new Error(
      "slot must be an ISO date and time, for example 2027-01-15T10:00:00Z",
    );
  }
  const slot = new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

  return { desk, slot };
}

export function intentOperationId(
  conversationId: string,
  input: ReserveInput,
): string {
  const hash = createHash("sha256")
    .update(`${conversationId}|${input.desk}|${input.slot}`)
    .digest("hex")
    .slice(0, 12)
    .toUpperCase();
  return `INT-${hash}`;
}
