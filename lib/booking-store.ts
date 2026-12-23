import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import type { Booking, ReserveInput, ReserveResult } from "./types";

export type BookingStore = ReturnType<typeof createBookingStore>;

export function createBookingStore(filename: string) {
  if (filename !== ":memory:") {
    mkdirSync(dirname(filename), { recursive: true });
  }

  const db = new Database(filename);
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      receipt_id TEXT NOT NULL UNIQUE,
      operation_id TEXT NOT NULL UNIQUE,
      desk TEXT NOT NULL,
      slot TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `);

  const columns = db.prepare("PRAGMA table_info(bookings)").all() as {
    name: string;
  }[];
  if (!columns.some((column) => column.name === "conversation_id")) {
    db.exec("ALTER TABLE bookings ADD COLUMN conversation_id TEXT");
  }

  const findByOperation = db.prepare(
    `SELECT id, receipt_id, operation_id, desk, slot, created_at
     FROM bookings WHERE operation_id = ?`,
  );
  const insert = db.prepare(
    `INSERT INTO bookings (id, receipt_id, operation_id, desk, slot, created_at, conversation_id)
     VALUES (@id, @receiptId, @operationId, @desk, @slot, @createdAt, @conversationId)`,
  );
  const countIntent = db.prepare(
    `SELECT COUNT(*) AS count
     FROM bookings WHERE conversation_id = ? AND desk = ? AND slot = ?`,
  );
  const listStatement = db.prepare(
    `SELECT id, receipt_id, operation_id, desk, slot, created_at
     FROM bookings WHERE conversation_id = ? ORDER BY created_at ASC, id ASC`,
  );
  const clearStatement = db.prepare(
    "DELETE FROM bookings WHERE conversation_id = ?",
  );

  function mapRow(row: Record<string, string>): Booking {
    return {
      id: row.id,
      receiptId: row.receipt_id,
      operationId: row.operation_id,
      desk: row.desk,
      slot: row.slot,
      createdAt: row.created_at,
    };
  }

  return {
    reserve(
      input: ReserveInput,
      operationId: string,
      conversationId?: string,
    ): ReserveResult {
      return Sentry.startSpan(
        {
          name: "sqlite reserve booking",
          op: "db",
          attributes: {
            "booking.operation_id": operationId,
            "booking.desk": input.desk,
            "booking.slot": input.slot,
          },
        },
        () => {
          const existing = findByOperation.get(operationId) as
            | Record<string, string>
            | undefined;

          if (existing) {
            Sentry.getActiveSpan()?.setAttributes({
              "booking.result": "existing",
              "booking.receipt_id": existing.receipt_id,
            });
            return {
              receiptId: existing.receipt_id,
              bookingId: existing.id,
              operationId,
              desk: existing.desk,
              slot: existing.slot,
              alreadyExisted: true,
            };
          }

          const id = randomUUID();
          const receiptId = `BK-${randomUUID().slice(0, 8).toUpperCase()}`;
          const createdAt = new Date().toISOString();

          insert.run({
            id,
            receiptId,
            operationId,
            desk: input.desk,
            slot: input.slot,
            createdAt,
            conversationId: conversationId ?? null,
          });

          Sentry.getActiveSpan()?.setAttributes({
            "booking.result": "saved",
            "booking.receipt_id": receiptId,
          });

          return {
            receiptId,
            bookingId: id,
            operationId,
            desk: input.desk,
            slot: input.slot,
            alreadyExisted: false,
          };
        },
      );
    },

    countForIntent(conversationId: string, desk: string, slot: string): number {
      const row = countIntent.get(conversationId, desk, slot) as {
        count: number;
      };
      return row.count;
    },

    list(conversationId: string): Booking[] {
      return (listStatement.all(conversationId) as Record<string, string>[]).map(mapRow);
    },

    clear(conversationId: string) {
      clearStatement.run(conversationId);
    },

    close() {
      db.close();
    },
  };
}
