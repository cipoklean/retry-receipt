"use client";

import { useEffect, useState } from "react";
import type { Booking, RetryStrategy, RunResult } from "@/lib/types";

const initialPrompt = "Book Desk A tomorrow at 10:00";

export default function RetryReceiptDemo() {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [strategy, setStrategy] = useState<RetryStrategy>("fixed");
  const [faultInjected, setFaultInjected] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/bookings")
      .then((response) => response.json())
      .then((data: { bookings: Booking[] }) => setBookings(data.bookings))
      .catch(() => setError("Could not load the booking ledger."));
  }, []);

  async function runAgent() {
    setRunning(true);
    setError(null);

    try {
      const response = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          strategy,
          injectLostAcknowledgement: faultInjected,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "The booking run failed.");
      }

      setResult(data as RunResult);
      setBookings((data as RunResult).bookings);
    } catch (runError) {
      setError(
        runError instanceof Error ? runError.message : "The booking run failed.",
      );
    } finally {
      setRunning(false);
    }
  }

  async function reset() {
    await fetch("/api/bookings", { method: "DELETE" });
    setBookings([]);
    setResult(null);
    setError(null);
  }

  const bookingsCreated = result?.bookingsCreated ?? 0;

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="mb-8 flex flex-col justify-between gap-5 border-b border-slate-200 pb-7 sm:flex-row sm:items-end">
        <div>
          <div className="mb-3 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-lg font-bold text-white">
              R
            </span>
            <span className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
              Sentry agent lab
            </span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            Retry Receipt
          </h1>
          <p className="mt-2 max-w-2xl text-slate-600">
            The agent says “booked.” The ledger proves whether it happened once
            or twice.
          </p>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className="font-semibold">Controlled fault:</span> the first
          confirmation is lost after the database commit.
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Step 1 · Run the same scenario
            </p>
            <h2 className="mt-1 text-xl font-semibold text-slate-950">
              Booking request
            </h2>
          </div>

          <label
            htmlFor="prompt"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Ask the agent
          </label>
          <textarea
            id="prompt"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            rows={3}
            className="w-full resize-none rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-950 outline-none transition focus:border-slate-950 focus:ring-2 focus:ring-slate-200"
          />

          <div className="mt-5">
            <span className="mb-2 block text-sm font-medium text-slate-700">
              Retry identity strategy
            </span>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1.5">
              <button
                type="button"
                onClick={() => setStrategy("naive")}
                className={`rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  strategy === "naive"
                    ? "bg-white text-red-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                Naive · new ID
              </button>
              <button
                type="button"
                onClick={() => setStrategy("fixed")}
                className={`rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  strategy === "fixed"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                Fixed · same ID
              </button>
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {strategy === "naive"
                ? "Every retry receives a new operation ID, so SQLite inserts another row."
                : "Both attempts reuse the request ID, so SQLite returns the existing receipt."}
            </p>
          </div>

          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-4">
            <input
              type="checkbox"
              checked={faultInjected}
              onChange={(event) => setFaultInjected(event.target.checked)}
              className="mt-0.5 h-4 w-4 accent-slate-950"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800">
                Lose the first acknowledgement
              </span>
              <span className="mt-0.5 block text-sm text-slate-500">
                The booking commits, then the harness retries once.
              </span>
            </span>
          </label>

          <div className="mt-6 flex gap-3">
            <button
              type="button"
              onClick={runAgent}
              disabled={running || prompt.trim().length < 3}
              className="flex-1 rounded-xl bg-slate-950 px-5 py-3 font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {running ? "Running agent…" : "Run agent"}
            </button>
            <button
              type="button"
              onClick={reset}
              disabled={running}
              className="rounded-xl border border-slate-300 px-5 py-3 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Reset
            </button>
          </div>

          {error && (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}
        </section>

        <section className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-slate-950 p-5 text-white shadow-sm sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Step 2 · Read the response
                </p>
                <h2 className="mt-1 text-xl font-semibold">Agent answer</h2>
              </div>
              {result && (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    result.strategy === "fixed"
                      ? "bg-emerald-400/15 text-emerald-300"
                      : "bg-red-400/15 text-red-300"
                  }`}
                >
                  {result.strategy === "fixed" ? "Idempotent" : "Naive retry"}
                </span>
              )}
            </div>

            {result ? (
              <div className="mt-5">
                <p className="text-lg leading-8 text-slate-100">
                  “{result.answer}”
                </p>
                <div className="mt-5 grid grid-cols-3 gap-3 border-t border-slate-800 pt-5">
                  <Metric label="Bookings" value={String(bookingsCreated)} alert={bookingsCreated > 1} />
                  <Metric label="Latency" value={`${result.latencyMs} ms`} />
                  <Metric
                    label="Tokens"
                    value={result.totalTokens?.toLocaleString() ?? "n/a"}
                  />
                </div>
                <div className="mt-5 space-y-2 text-xs text-slate-400">
                  <p>
                    <span className="text-slate-500">Request:</span>{" "}
                    <span className="font-mono text-slate-300">
                      {result.requestId}
                    </span>
                  </p>
                  <p>
                    <span className="text-slate-500">Trace:</span>{" "}
                    <span className="font-mono text-slate-300">
                      {result.traceId ?? "Sentry not configured"}
                    </span>
                  </p>
                  <p>
                    <span className="text-slate-500">Model:</span>{" "}
                    {result.modelUsed
                      ? result.model
                      : "Deterministic parser · add SANDBASE_API_KEY for model tracing"}
                  </p>
                  {result.estimatedCostUsd !== null && (
                    <p>
                      <span className="text-slate-500">Estimated model cost:</span>{" "}
                      ${result.estimatedCostUsd.toFixed(6)}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-xl border border-dashed border-slate-700 px-4 py-8 text-center text-sm leading-6 text-slate-400">
                Run the naive strategy to reproduce the duplicate.
                <br />
                Then run the fixed strategy with the same fault.
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Step 3 · Inspect the attempts
            </p>
            <h2 className="mt-1 text-xl font-semibold text-slate-950">
              What actually happened
            </h2>
            {result ? (
              <ol className="mt-5 space-y-3">
                {result.attempts.map((attempt) => (
                  <li
                    key={`${attempt.attempt}-${attempt.operationId}`}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-slate-800">
                        Attempt {attempt.attempt}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          attempt.outcome === "lost_acknowledgement"
                            ? "bg-amber-100 text-amber-800"
                            : attempt.outcome === "existing"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        {attempt.outcome.replaceAll("_", " ")}
                      </span>
                    </div>
                    <p className="mt-2 break-all font-mono text-xs leading-5 text-slate-500">
                      operation: {attempt.operationId}
                    </p>
                    {attempt.receiptId && (
                      <p className="mt-1 text-sm text-slate-700">
                        Receipt: <span className="font-mono">{attempt.receiptId}</span>
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-4 text-sm text-slate-500">
                The attempt timeline appears after the first run.
              </p>
            )}
          </div>
        </section>
      </div>

      <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Independent proof
            </p>
            <h2 className="mt-1 text-xl font-semibold text-slate-950">
              Saved booking ledger
            </h2>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-700">
            {bookings.length} {bookings.length === 1 ? "row" : "rows"}
          </span>
        </div>

        {bookings.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3 font-medium">Receipt</th>
                  <th className="px-6 py-3 font-medium">Desk</th>
                  <th className="px-6 py-3 font-medium">Time slot</th>
                  <th className="px-6 py-3 font-medium">Operation ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((booking) => (
                  <tr key={booking.id}>
                    <td className="px-6 py-4 font-mono font-medium text-slate-900">
                      {booking.receiptId}
                    </td>
                    <td className="px-6 py-4 text-slate-700">{booking.desk}</td>
                    <td className="px-6 py-4 font-mono text-xs text-slate-600">
                      {booking.slot}
                    </td>
                    <td className="max-w-56 truncate px-6 py-4 font-mono text-xs text-slate-500">
                      {booking.operationId}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-6 py-10 text-center text-sm text-slate-500">
            No bookings saved. Run the agent to create the first receipt.
          </p>
        )}
      </section>

      <footer className="mt-6 flex flex-col justify-between gap-2 text-xs leading-5 text-slate-500 sm:flex-row">
        <p>
          Fault injection and the single retry are controlled by the harness,
          not hidden model behavior.
        </p>
        <p>One request ID + one unique constraint = a safe retry.</p>
      </footer>
    </main>
  );
}

function Metric({
  label,
  value,
  alert = false,
}: {
  label: string;
  value: string;
  alert?: boolean;
}) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-slate-500">{label}</p>
      <p
        className={`mt-1 text-xl font-semibold ${
          alert ? "text-red-400" : "text-white"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
