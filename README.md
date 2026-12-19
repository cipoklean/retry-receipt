# Retry Receipt

A local booking-agent lab for the Sentry Agent Tracing challenge. The agent can report success after a retry while the ledger reveals a duplicate write. Sentry shows where the write, lost acknowledgement, and retry happen; a stable request ID fixes the replay.

## What this demonstrates

1. The harness sends a booking request to the `reserveDesk` tool.
2. The tool commits a SQLite booking.
3. A disclosed, controlled fault loses the first acknowledgement.
4. The harness retries once.
5. **Naive mode** gives the retry a new operation ID, creating a second booking.
6. **Fixed mode** reuses the original request ID, returning the original receipt.

The retry and fault are deliberately harness-controlled, not left to model discretion.

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

No credentials are needed to reproduce the database behavior. Without a SandBase key, a deterministic parser extracts the desk and time and calls the same real tool.

### Enable the SandBase model run

```bash
cp .env.example .env.local
```

Set:

```text
SANDBASE_API_KEY=...
SANDBASE_BASE_URL=https://api.sandbase.ai/v1
SANDBASE_MODEL=deepseek/deepseek-v4.1-flash:free
```

Get the key from [SandBase](https://www.sandbase.ai/). Keep it in `.env.local`; the file is ignored by git.

The server uses `generateText`, SandBase's OpenAI-compatible chat endpoint, and one `reserveDesk` tool. The selected model is free, so the default estimated cost is `$0` even when token counts are present. Restart the dev server after changing environment variables.

### Enable Sentry

Set:

```text
Sentry.io → Settings → Projects → Retry Receipt → Client Keys (DSN)
SENTRY_DSN=https://...
NEXT_PUBLIC_SENTRY_DSN=https://...
```

The app samples 100% of traces and records model inputs/outputs. Do not use real customer data. For source-map upload during a production build, also set `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT`.

## Reproduce the bug

1. Click **Reset**.
2. Select **Naive · new ID**.
3. Keep **Lose the first acknowledgement** checked.
4. Click **Run agent**.
5. Read the answer, then compare it with the ledger: two rows were saved.
6. Open the Sentry trace for the request.

The trace should show the model call, tool call, token usage, `reserveDesk attempt 1`, `reserveDesk attempt 2`, the committed booking, and the lost acknowledgement.

## Replay the fix

1. Click **Reset**.
2. Select **Fixed · same ID**.
3. Keep the same prompt and the same fault.
4. Click **Run agent**.
5. Confirm the ledger has one row and attempt two reports `existing`.
6. Run again after resetting with a genuinely new request to confirm the fix does not block legitimate bookings.

## Tests

```bash
npm test
```

Four cases cover the no-fault path, duplicate naive retry, stable-ID replay, and a genuinely new request.

## Evidence capture

Runs append JSON lines to `artifacts/runs.jsonl` unless `RECORD_RUNS=false`. Each row contains the strategy, attempt IDs, booking IDs, latency, token counts, estimated cost, and Sentry trace ID.

The cost estimate uses these defaults, editable in `.env.local`:

```text
MODEL_INPUT_PRICE_PER_MILLION=0
MODEL_OUTPUT_PRICE_PER_MILLION=0
```

They match the free SandBase model. Update them if you switch to a paid model. For matched evidence, reset the ledger and run each strategy five times with the same prompt, model, settings, and fault state.

## Architecture

```text
app/page.tsx                    Single-page demo
app/api/book/route.ts           Starts one agent run
app/api/bookings/route.ts       Ledger read and reset
lib/agent.ts                    Model and reserveDesk tool
lib/retry.ts                    Naive and fixed harness retry
lib/booking-store.ts            SQLite persistence and Sentry spans
lib/runtime.ts                  Store lifecycle and cost estimate
lib/measurements.ts             JSONL measurement capture
tests/retry.test.ts             Deterministic regression tests
instrumentation.ts              Sentry server setup
```

## Security and limits

- Local demo only; no authentication or real reservation provider.
- Booking data is stored in `data/bookings.db` and ignored by git.
- Model inputs/outputs are sent to Sentry when configured; use synthetic prompts only.
- Naive mode is intentionally unsafe and exists only to reproduce the bug.
- One process-local SQLite store is appropriate for this local demo, not a multi-instance deployment.
