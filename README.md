# Retry Receipt

A desk-booking agent that shows how a retry writes the same booking twice, and how Sentry traces find it.

> An agent can report one receipt while its tool has written two rows. Latency, tokens and cost look the same either way. Retry Receipt runs that failure on demand, records it in Sentry, and shows which key actually fixes it.

- **Built for:** the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)
- **Live lab:** [retry-receipt.158-180-57-167.sslip.io/lab](https://retry-receipt.158-180-57-167.sslip.io/lab)
- **Shows:** a lost acknowledgement, three retry identities, one Sentry trace per run
- **Results:** [`evidence/`](evidence), 40 runs with trace IDs

## Why This Matters

A caller that gets no response cannot tell whether the write happened. AWS describes this in [Making retries safe with idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/), and Stripe's [idempotent requests](https://docs.stripe.com/api/idempotent_requests) exist so that a repeated request does not create a second object.

A key only covers the scope it was created for. In our runs a request ID stopped the retry inside one request, and the booking was still duplicated in 5 of 5 conversations where the user asked again.

## How It Works

```text
 prompt ──> POST /api/book ──> model call 1 ──> reserveDesk
                                                   │
                                 attempt 1: commit, acknowledgement dropped
                                 attempt 2: retry with an operation ID
                                                   │
                    naive   new ID per attempt ────┤──> second row
                    fixed   request ID ────────────┤──> same row, until asked again
                    intent  conversation+desk+slot ┘──> same row, also when asked again
                                                   │
                              model call 2, or answer from the receipt
                                                   │
                              count rows for this booking ──> Sentry span
```

The harness injects the dropped acknowledgement and the single retry. The model does not cause either.

## Architecture & Capability Mapping

| Module | What it powers |
|---|---|
| `lib/agent.ts` | Model calls, the `reserveDesk` tool, the run deadline, recovery from the receipt, outcome attributes |
| `lib/retry.ts` | The injected fault, the retry, and the operation ID for each identity |
| `lib/intent.ts` | Desk and time normalization, and the intent key |
| `lib/booking-store.ts` | SQLite ledger, unique operation IDs, rows per intent |
| `app/api/book/route.ts` | Request validation, run limits, Sentry conversation ID |
| `lib/measurements.ts` | One JSON line per run in `artifacts/runs.jsonl` |
| Sentry AI instrumentation | `gen_ai.*` spans for the agent, model calls, tool call and tokens |
| Sentry custom spans | `booking.harness`, `booking.retry` and `db` spans with `booking.*` attributes |

## Try It in 5 Minutes

Use the [live lab](https://retry-receipt.158-180-57-167.sslip.io/lab), or run it locally (below).

1. Keep the prompt and **Lose the first acknowledgement** as they are.
2. Select **Naive** and run once. The answer cites one receipt; the ledger has two rows.
3. Select **Fixed** and run twice. The first run writes one row. The second adds another.
4. Select **Intent**, tick **Answer from the receipt**, and run twice. There is one row and one receipt, with one model call per run.
5. With Sentry configured, search for the trace ID shown in the lab. `booking.rows_for_intent` on the `booking harness` span is the number of rows for that booking.

The ledger shows only your conversation. **Reset** clears it and starts a new one. Changing the identity also starts a new conversation.

## Safety, Privacy & Guardrails

1. Synthetic data only. Prompts and replies are sent to Sentry and to the model provider.
2. There is no login. A public instance should set the run limits in `.env.example`; a refused run returns 429 and writes nothing. The visitor limit trusts `X-Forwarded-For`, so the proxy in front must overwrite that header, as Caddy does by default.
3. Naive mode is unsafe on purpose.
4. The intent key covers one conversation. Reloading the lab starts a new one, so asking again there books again. The key also does not stop two people from booking the same desk; that needs a uniqueness rule on desk and time.
5. A run stops after `RUN_TIMEOUT_SECONDS` (default 120). If the booking was already saved, the run returns its receipt; otherwise it returns 504.
6. The ledger is one SQLite file for one server process.
7. No real reservation system is connected.

## Engineering Highlights (Verified)

Measured on 23 December 2026 on the live server at commit `cd203f8`, calling the app directly rather than through the public URL, with `deepseek/deepseek-v4.1-flash:free`. Each setup had 5 conversations that asked for the same booking twice. All 40 runs completed.

| Setup | Rows after asking twice | Model calls per run | Median tokens | Median latency (range) |
|---|---:|---:|---:|---:|
| Naive | 4 | 2 | 1,246 | 7.4 s (4.0–13.5) |
| Request ID | 2 | 2 | 1,238 | 5.7 s (3.9–9.2) |
| Intent key | 1 | 2 | 1,248 | 6.5 s (3.9–10.1) |
| Intent key, answer from the receipt | 1 | 1 | 602 | 3.3 s (2.3–11.7) |

- Row counts were identical in all 5 conversations of each setup.
- All 40 runs had their own trace ID.
- 45 automated tests cover the retry identities, database migration, late model failure, the deadline, invalid times and request validation.
- Free-tier latency varies: single runs on 21 December took 22 to 76 seconds.

Recompute the table with `python3 evidence/analyse.py evidence/runs-2026-12-23.jsonl`.

## Repository Structure

```text
app/
  (site)/                 product page at /
  (lab)/lab/              live lab at /lab
  api/book/               runs the agent
  api/bookings/           reads and resets one conversation's ledger
  retry-receipt-demo.tsx  lab client component
lib/                      agent, retry, intent key, ledger, run limits
tests/                    Vitest suites
evidence/                 capture script, analysis, raw results
public/                   styles, images, fonts
instrumentation.ts        Sentry server setup
instrumentation-client.ts Sentry browser setup
```

## Local Development & Verification

```bash
npm install
npm run dev        # http://localhost:3000/lab
```

No keys are needed: without one, a small parser replaces the model and calls the same tool. For the real model and Sentry, copy the example file and fill in `SANDBASE_API_KEY`, `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN`:

```bash
cp .env.example .env.local
```

Checks:

```bash
npm test
npm run lint
npx next typegen && npx tsc --noEmit
npm run build
npm start
```

## Disclaimer

This is a contest demo, not a booking product. The fault is injected in every run, so the results do not estimate how often acknowledgements are lost in production.
