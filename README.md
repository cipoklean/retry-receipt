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

Open [http://localhost:3000/lab](http://localhost:3000/lab) for the walkthrough. The product page at `/` links to it.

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

The model is told today's date (UTC), so relative dates such as "tomorrow" resolve. If it replies without calling `reserveDesk`, for example to ask for a missing time, the run returns that reply with `outcome: "no_booking"` and nothing is written.

### Enable Sentry

Copy the DSN from Sentry.io → Settings → Projects → Retry Receipt → Client Keys (DSN), then set:

```text
SENTRY_DSN=https://...
NEXT_PUBLIC_SENTRY_DSN=https://...
```

`SENTRY_ENVIRONMENT` tags server events and `NEXT_PUBLIC_SENTRY_ENVIRONMENT` tags browser events. Both default to `development`.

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

The suite covers the retry harness (no fault, naive duplicate, stable-ID replay, a new request), the agent (today's date in the instructions, a reply without a tool call, several tool calls in one run), the evidence file, and request validation.

## Evidence capture

Runs append JSON lines to `artifacts/runs.jsonl` unless `RECORD_RUNS=false`. Each row contains the status (`ok` or `error`), the prompt, the git revision, the strategy, the attempts, the booking IDs this run created, latency, token counts, estimated cost, and Sentry trace ID. Failed runs are recorded too.

The cost estimate uses these defaults, editable in `.env.local`:

```text
MODEL_INPUT_PRICE_PER_MILLION=0
MODEL_OUTPUT_PRICE_PER_MILLION=0
```

They match the free SandBase model. Update them if you switch to a paid model. For matched evidence, reset the ledger and run each strategy five times with the same prompt, model, settings, and fault state.

## Architecture

```text
app/(site)/page.tsx             Kit-built product page at /
app/(site)/layout.tsx           Product page shell (fonts, kit assets)
app/(lab)/lab/page.tsx          Live retry lab at /lab
app/(lab)/layout.tsx            Lab shell (no kit scripts)
app/retry-receipt-demo.tsx      The interactive lab client component
app/(site)/kit-scripts.tsx             Deferred kit script loader
app/api/book/route.ts           Starts one agent run
app/api/bookings/route.ts       Ledger read and reset
lib/agent.ts                    Model and reserveDesk tool
lib/retry.ts                    Naive and fixed harness retry
lib/booking-store.ts            SQLite persistence and Sentry spans
lib/runtime.ts                  Store lifecycle, cost estimate, run limiter
lib/rate-limit.ts               Sliding-window run limits
lib/measurements.ts             JSONL measurement capture
tests/retry.test.ts             Deterministic regression tests
instrumentation.ts              Sentry server setup
```

## Security and limits

- No authentication and no real reservation provider. A public instance should set the run limits below and use synthetic prompts only.
- Booking data is stored in `data/bookings.db` and ignored by git.
- Model inputs/outputs are sent to Sentry when configured; use synthetic prompts only.
- Naive mode is intentionally unsafe and exists only to reproduce the bug.
- One process-local SQLite store is appropriate for this local demo, not a multi-instance deployment.

Run limits: POST /api/book can be rate-limited for a public instance. RUN_LIMIT_PER_VISITOR caps runs per visitor per RUN_LIMIT_PER_VISITOR_WINDOW_SECONDS (default 600); RUN_LIMIT_GLOBAL caps all runs per RUN_LIMIT_GLOBAL_WINDOW_SECONDS (default 86400). Empty or invalid values turn a limit off. A refused run returns 429 with a Retry-After header and writes nothing.
