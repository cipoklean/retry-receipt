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
    try {
      await fetch("/api/bookings", { method: "DELETE" });
      setBookings([]);
      setResult(null);
      setError(null);
    } catch {
      setError("Could not reset the booking ledger.");
    }
  }

  const bookingsCreated = result?.bookingsCreated ?? 0;
  const noBooking = result?.outcome === "no_booking";

  return (
    <div className="lab-app" aria-label="Live retry lab">
      <section className="lab-card lab-controls" aria-labelledby="lab-controls-title">
        <div className="lab-card__head">
          <h2 id="lab-controls-title">Booking request</h2>
        </div>

        <label className="lab-label" htmlFor="prompt">Ask the agent</label>
        <textarea
          id="prompt"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          rows={2}
        />

        <fieldset className="lab-fieldset">
          <legend>Retry identity</legend>
          <div className="strategy-switch">
            <button
              type="button"
              aria-pressed={strategy === "naive"}
              onClick={() => setStrategy("naive")}
            >
              Naive · new ID
            </button>
            <button
              type="button"
              aria-pressed={strategy === "fixed"}
              onClick={() => setStrategy("fixed")}
            >
              Fixed · same ID
            </button>
          </div>
        </fieldset>

        <label className="fault-check">
          <input
            type="checkbox"
            aria-label="Lose the first acknowledgement"
            checked={faultInjected}
            onChange={(event) => setFaultInjected(event.target.checked)}
          />
          <span>
            <strong>Lose the first acknowledgement</strong>
            <small>The booking commits, then the harness retries once.</small>
          </span>
        </label>

        <div className="lab-actions">
          <button
            className="btn btn--primary"
            type="button"
            onClick={runAgent}
            disabled={running || prompt.trim().length < 3}
          >
            {running ? "Running agent…" : "Run agent"}
          </button>
          <button className="btn" type="button" onClick={reset} disabled={running}>
            Reset
          </button>
        </div>

        {error && <p role="alert" className="lab-error">{error}</p>}
      </section>

      <div className="lab-right">
        <section className="lab-card lab-result" aria-labelledby="lab-result-title">
          <div className="lab-card__head lab-card__head--row">
            <h2 id="lab-result-title">Agent answer</h2>
            {result && (
              <span className={`lab-badge ${noBooking ? "lab-badge--muted" : result.strategy === "fixed" ? "lab-badge--good" : "lab-badge--warn"}`}>
                {noBooking ? "No booking" : result.strategy === "fixed" ? "Idempotent" : "Naive retry"}
              </span>
            )}
          </div>

          {result ? (
            <div className="result-body">
              <p className="agent-answer">“{result.answer}”</p>
              {noBooking && (
                <p className="no-booking-note">reserveDesk did not run in this request, so nothing was written.</p>
              )}
              <dl className="metrics">
                <div className={bookingsCreated > 1 ? "metric metric--alert" : "metric"}>
                  <dt>Bookings</dt><dd>{bookingsCreated}</dd>
                </div>
                <div className="metric">
                  <dt>Latency</dt><dd>{result.latencyMs} ms</dd>
                </div>
                <div className="metric">
                  <dt>Tokens</dt><dd>{result.totalTokens?.toLocaleString() ?? "n/a"}</dd>
                </div>
              </dl>
              <dl className="run-meta">
                <div><dt>Request ID</dt><dd className="mono">{result.requestId}</dd></div>
                <div><dt>Trace ID</dt><dd className="mono">{result.traceId ?? "Sentry not configured"}</dd></div>
                <div><dt>Model</dt><dd>{result.modelUsed ? result.model : "Deterministic parser · add SANDBASE_API_KEY for model tracing"}</dd></div>
                {result.estimatedCostUsd !== null && (
                  <div><dt>Estimated cost</dt><dd>${result.estimatedCostUsd.toFixed(6)}</dd></div>
                )}
              </dl>
            </div>
          ) : (
            <div className="result-empty">
              <p>Run the naive strategy to reproduce the duplicate, then run the fixed strategy with the same fault.</p>
              <dl className="metrics" aria-hidden="true">
                <div className="metric"><dt>Bookings</dt><dd>—</dd></div>
                <div className="metric"><dt>Latency</dt><dd>—</dd></div>
                <div className="metric"><dt>Tokens</dt><dd>—</dd></div>
              </dl>
              <dl className="run-meta" aria-hidden="true">
                <div><dt>Request ID</dt><dd>—</dd></div>
                <div><dt>Trace ID</dt><dd>—</dd></div>
                <div><dt>Model</dt><dd>—</dd></div>
              </dl>
            </div>
          )}
        </section>

        <section className="lab-card lab-attempts" aria-labelledby="lab-attempts-title">
          <div className="lab-card__head">
            <h2 id="lab-attempts-title">Attempts</h2>
          </div>
          {result ? (
            result.attempts.length > 0 ? (
              <ol className="attempt-list">
                {result.attempts.map((attempt, index) => (
                  <li key={index}>
                    <div className="attempt-line">
                      <strong>Attempt {attempt.attempt}</strong>
                      <span className={`lab-badge ${attempt.outcome === "lost_acknowledgement" ? "lab-badge--warn" : attempt.outcome === "existing" ? "lab-badge--good" : ""}`}>
                        {attempt.outcome.replaceAll("_", " ")}
                      </span>
                    </div>
                    <p className="mono attempt-op">operation ID {attempt.operationId}</p>
                    {attempt.receiptId && <p>Receipt <span className="mono">{attempt.receiptId}</span></p>}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="lab-empty">There are no attempts.</p>
            )
          ) : (
            <p className="lab-empty">The attempt timeline appears after the first run.</p>
          )}
        </section>
      </div>

      <section className="lab-card lab-ledger" aria-labelledby="lab-ledger-title">
        <div className="lab-card__head lab-card__head--row">
          <h2 id="lab-ledger-title">Saved booking ledger</h2>
          <span className="ledger-count">{bookings.length} {bookings.length === 1 ? "row" : "rows"}</span>
        </div>
        <div className="ledger-scroll">
          <table>
            <thead>
              <tr><th>Receipt</th><th>Desk</th><th>Time slot</th><th>Operation ID</th></tr>
            </thead>
            <tbody>
              {bookings.length > 0 ? (
                bookings.map((booking) => (
                  <tr key={booking.id}>
                    <td className="mono">{booking.receiptId}</td>
                    <td>{booking.desk}</td>
                    <td className="mono">{booking.slot}</td>
                    <td className="mono">{booking.operationId}</td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={4} className="ledger-empty-cell">No bookings saved. Run the agent to create the first receipt.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
