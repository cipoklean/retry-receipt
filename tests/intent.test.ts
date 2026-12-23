import { describe, expect, it } from "vitest";
import { intentOperationId, normalizeReserveInput } from "../lib/intent";

describe("normalizeReserveInput", () => {
  it("normalizes desk spellings to Desk <X>", () => {
    for (const desk of ["desk a", "Desk A", " A "]) {
      expect(normalizeReserveInput({ desk, slot: "2027-01-15T10:00:00Z" }).desk).toBe("Desk A");
    }
  });

  it("converts an offset slot to UTC", () => {
    expect(
      normalizeReserveInput({ desk: "Desk A", slot: "2027-01-15T12:00:00+02:00" }).slot,
    ).toBe("2027-01-15T10:00:00Z");
  });

  it("treats a missing zone as UTC", () => {
    expect(
      normalizeReserveInput({ desk: "Desk A", slot: "2027-01-15T10:00:00" }).slot,
    ).toBe("2027-01-15T10:00:00Z");
  });

  it("throws for invalid slots", () => {
    for (const slot of ["not a date", "2027-02-30T10:00:00Z"]) {
      expect(() => normalizeReserveInput({ desk: "Desk A", slot })).toThrow(
        "slot must be an ISO date and time, for example 2027-01-15T10:00:00Z",
      );
    }
  });

  it("throws for an empty desk", () => {
    expect(() => normalizeReserveInput({ desk: "  ", slot: "2027-01-15T10:00:00Z" })).toThrow();
  });
});

describe("intentOperationId", () => {
  const input = { desk: "Desk A", slot: "2027-01-15T10:00:00Z" };

  it("is stable for the same conversation, desk and slot", () => {
    expect(intentOperationId("CONV-0123456789ABCDEF", input)).toBe(
      intentOperationId("CONV-0123456789ABCDEF", input),
    );
    expect(intentOperationId("CONV-0123456789ABCDEF", input)).toMatch(/^INT-[0-9A-F]{12}$/);
  });

  it("differs for a different conversation or slot", () => {
    const base = intentOperationId("CONV-0123456789ABCDEF", input);
    expect(intentOperationId("CONV-FEDCBA9876543210", input)).not.toBe(base);
    expect(
      intentOperationId("CONV-0123456789ABCDEF", { desk: "Desk A", slot: "2027-01-16T10:00:00Z" }),
    ).not.toBe(base);
  });
});
