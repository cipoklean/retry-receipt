"use client";

import { useEffect, useState } from "react";
import type { Booking, RetryStrategy, RunResult } from "@/lib/types";

const initialPrompt = "Book Desk A tomorrow at 10:00";

export default function RetryReceiptDemo() {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [strategy, setStrategyState] = useState<RetryStrategy>("naive");
  const [faultInjected, setFaultInjected] = useState(true);
  const [receiptAnswer, setReceiptAnswer] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [runningSeconds, setRunningSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setRunningSeconds((seconds) => seconds + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);

  function newConversationId() {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return `CONV-${[...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  }

  function ensureConversationId() {
    if (conversationId) return conversationId;
    const created = newConversationId();
    setConversationId(created);
    return created;
  }

  function setStrategy(next: RetryStrategy) {
    if (next !== strategy) {
      setConversationId(null);
      setResult(null);
      setBookings([]);
      setError(null);
    }
    setStrategyState(next);
  }

  async function reloadLedger(id: string) {
    try {
      const response = await fetch(`/api/bookings?conversationId=${id}`);
      const data = (await response.json()) as { bookings: Booking[] };
      setBookings(data.bookings);
    } catch {
      setError("Could not load the booking ledger.");
    }
  }

  async function runAgent() {
    setRunningSeconds(0);
    setRunning(true);
    setError(null);

    const runConversationId = ensureConversationId();
    try {
      const response = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          strategy,
          replyFrom: receiptAnswer ? "receipt" : "model",
          conversationId: runConversationId,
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
      reloadLedger(runConversationId);
    } finally {
      setRunning(false);
    }
  }

  async function reset() {
    try {
      if (conversationId) {
        const response = await fetch(`/api/bookings?conversationId=${conversationId}`, { method: "DELETE" });
        if (!response.ok) throw new Error("reset failed");
      }
      setBookings([]);
      setResult(null);
      setError(null);
      setConversationId(null);
    } catch {
      setError("Could not reset the booking ledger.");
    }
  }

  const bookingsCreated = result?.bookingsCreated ?? 0;
  const noBooking = result?.outcome === "no_booking";
  const rowsForIntent = result?.rowsForIntent ?? null;
  const askedAgain =
    result?.strategy === "fixed" && rowsForIntent !== null && rowsForIntent > 1;
  const badgeClass = noBooking
    ? "lab-badge--muted"
    : askedAgain || result?.strategy === "naive"
      ? "lab-badge--warn"
      : "lab-badge--good";
  const badgeText = noBooking
    ? "No booking"
    : askedAgain
      ? `Asked again: ${rowsForIntent} rows`
      : result?.strategy === "naive"
        ? "Naive retry"
        : "Idempotent";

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
              disabled={running}
              onClick={() => setStrategy("naive")}
            >
              Naive · new ID
            </button>
            <button
              type="button"
              aria-pressed={strategy === "fixed"}
              disabled={running}
              onClick={() => setStrategy("fixed")}
            >
              Fixed · same ID
            </button>
            <button
              type="button"
              aria-pressed={strategy === "intent"}
              disabled={running}
              onClick={() => setStrategy("intent")}
            >
              Intent · same booking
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

        <label className="fault-check">
          <input
            type="checkbox"
            aria-label="Answer from the receipt"
            checked={receiptAnswer}
            onChange={(event) => setReceiptAnswer(event.target.checked)}
          />
          <span>
            <strong>Answer from the receipt</strong>
            <small>Skips the second model call once the booking is saved.</small>
          </span>
        </label>

        <div className="lab-actions">
          <button
            className="btn btn--primary"
            type="button"
            onClick={runAgent}
            disabled={running || prompt.trim().length < 3}
          >
            {running ? `Running agent… ${runningSeconds} s` : "Run agent"}
          </button>
          <button className="btn" type="button" onClick={reset} disabled={running}>
            Reset
          </button>
        </div>
        <p className="lab-quiet">The free model can take over a minute.</p>

        {error && <p role="alert" className="lab-error">{error}</p>}
      </section>

      <div className="lab-right">
        <section className="lab-card lab-result" aria-labelledby="lab-result-title">
          <div className="lab-card__head lab-card__head--row">
            <h2 id="lab-result-title">Agent answer</h2>
            {result && (
              <span className={`lab-badge ${badgeClass}`}>
                {badgeText}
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
                  <dt>Rows this run wrote</dt><dd>{bookingsCreated}</dd>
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
                <div><dt>Conversation</dt><dd className="mono">{result.conversationId}</dd></div>
                <div><dt>Model calls</dt><dd>{result.modelCalls !== null ? `${result.modelCalls} · answer from the ${result.answerSource}` : "n/a"}</dd></div>
                {rowsForIntent !== null && (
                  <div className={rowsForIntent > 1 ? "metric--alert" : undefined}><dt>Rows for this booking, all asks</dt><dd>{rowsForIntent}</dd></div>
                )}
                <div><dt>Trace ID</dt><dd className="mono">{result.traceId ?? "Sentry not configured"}</dd></div>
                <div><dt>Model</dt><dd>{result.modelUsed ? result.model : "Deterministic parser · add SANDBASE_API_KEY for model tracing"}</dd></div>
                {result.estimatedCostUsd !== null && (
                  <div><dt>Estimated cost</dt><dd>${result.estimatedCostUsd.toFixed(6)}</dd></div>
                )}
              </dl>
            </div>
          ) : (
            <div className="result-empty">
              <p>Run naive once to see the duplicate. Run fixed twice: asking again still adds a row. Run intent twice: it returns the first receipt.</p>
              <dl className="metrics" aria-hidden="true">
                <div className="metric"><dt>Rows this run wrote</dt><dd>—</dd></div>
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
          <h2 id="lab-ledger-title">Ledger for this conversation</h2>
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
