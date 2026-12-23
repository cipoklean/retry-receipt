import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { createBookingStore } from "../lib/booking-store";

describe("booking store migration", () => {
  let dir: string | null = null;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = null;
  });

  it("opens an old-schema database, keeps its rows and accepts new reserves", () => {
    dir = mkdtempSync(join(tmpdir(), "rr-store-"));
    const filename = join(dir, "bookings.db");

    const legacy = new Database(filename);
    legacy.exec(`
      CREATE TABLE bookings (
        id TEXT PRIMARY KEY,
        receipt_id TEXT NOT NULL UNIQUE,
        operation_id TEXT NOT NULL UNIQUE,
        desk TEXT NOT NULL,
        slot TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    `);
    legacy
      .prepare(
        "INSERT INTO bookings (id, receipt_id, operation_id, desk, slot, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run("id-1", "BK-LEGACY01", "op-1", "Desk A", "2027-01-15T10:00:00Z", "2027-01-01T00:00:00Z");
    legacy.close();

    const store = createBookingStore(filename);
    expect(store.list("CONV-0123456789ABCDEF")).toHaveLength(0);
    const result = store.reserve(
      { desk: "Desk B", slot: "2027-01-15T11:00:00Z" },
      "op-2",
      "CONV-0123456789ABCDEF",
    );
    expect(result.alreadyExisted).toBe(false);
    expect(store.list("CONV-0123456789ABCDEF")).toHaveLength(1);
    store.close();

    const check = new Database(filename);
    const rows = check.prepare("SELECT COUNT(*) AS count FROM bookings").get() as { count: number };
    expect(rows.count).toBe(2);
    check.close();
  });

  it("countForIntent counts only that conversation", () => {
    const store = createBookingStore(":memory:");
    const input = { desk: "Desk A", slot: "2027-01-15T10:00:00Z" };
    store.reserve(input, "op-a", "CONV-AAAAAAAAAAAAAAAA");
    store.reserve({ desk: "Desk B", slot: input.slot }, "op-b", "CONV-AAAAAAAAAAAAAAAA");
    store.reserve(input, "op-c", "CONV-BBBBBBBBBBBBBBBB");
    store.reserve(input, "op-d");

    expect(store.countForIntent("CONV-AAAAAAAAAAAAAAAA", input.desk, input.slot)).toBe(1);
    expect(store.countForIntent("CONV-AAAAAAAAAAAAAAAA", "Desk B", input.slot)).toBe(1);
    expect(store.countForIntent("CONV-BBBBBBBBBBBBBBBB", input.desk, input.slot)).toBe(1);
    expect(store.countForIntent("CONV-CCCCCCCCCCCCCCCC", input.desk, input.slot)).toBe(0);
    store.close();
  });

  it("list and clear touch only the given conversation", () => {
    const store = createBookingStore(":memory:");
    const input = { desk: "Desk A", slot: "2027-01-15T10:00:00Z" };
    store.reserve(input, "op-a", "CONV-AAAAAAAAAAAAAAAA");
    store.reserve({ desk: "Desk B", slot: input.slot }, "op-b", "CONV-BBBBBBBBBBBBBBBB");

    expect(store.list("CONV-AAAAAAAAAAAAAAAA")).toHaveLength(1);
    expect(store.list("CONV-BBBBBBBBBBBBBBBB")).toHaveLength(1);
    expect(store.list("CONV-CCCCCCCCCCCCCCCC")).toHaveLength(0);

    store.clear("CONV-AAAAAAAAAAAAAAAA");
    expect(store.list("CONV-AAAAAAAAAAAAAAAA")).toHaveLength(0);
    expect(store.list("CONV-BBBBBBBBBBBBBBBB")).toHaveLength(1);
    store.close();
  });
});
