import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

const githubUrl = "https://github.com/cipoklean/retry-receipt";

function chevron() {
  return (
    <svg className="chev" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MenuCard({ href, title, line, children }: { href: string; title: string; line: string; children: ReactNode }) {
  return (
    <a className="menu-card span-4" href={href}>
      <div className="panel rr-menu-panel">
        <div className="stage stage--fade-br">{children}</div>
      </div>
      <span className="t-card">{title}</span>
      <span className="t-small muted">{line}</span>
    </a>
  );
}

function Header() {
  return (
    <header className="nav">
      <div className="wrap nav__bar">
        <Link className="nav__logo" href="/" aria-label="Retry Receipt home">
          <span className="mark mark--initial" aria-hidden="true">R</span>
          Retry Receipt
        </Link>
        <nav className="nav__links" aria-label="Sections">
          <div className="nav__item">
            <a className="nav__link" href="#product">Product {chevron()}</a>
            <div className="nav__menu">
              <div className="wrap grid">
                <MenuCard href="#product" title="Live ledger" line="Two rows where the answer cites one">
                  <div className="rr-menu-visual rr-menu-ledger" aria-hidden="true">
                    <span>BK-7B1D6861</span><span>Desk A</span>
                    <span>BK-9D9D8F95</span><span>Desk A</span>
                  </div>
                </MenuCard>
                <MenuCard href="#trace" title="Trace tree" line="Both writes sit under one tool span">
                  <div className="rr-menu-visual rr-menu-trace" aria-hidden="true">
                    <span>invoke_agent</span><span>execute_tool</span><span>sqlite write</span>
                  </div>
                </MenuCard>
                <MenuCard href="#compare" title="Retry identity" line="New ID against reused request ID">
                  <div className="rr-menu-visual rr-menu-ops" aria-hidden="true">
                    <span>new ID</span><span>another ID</span><span>request ID</span><span>request ID</span>
                  </div>
                </MenuCard>
              </div>
            </div>
          </div>
          <div className="nav__item"><a className="nav__link" href="#trace">Trace</a></div>
          <div className="nav__item"><a className="nav__link" href="#compare">Compare</a></div>
          <div className="nav__item"><a className="nav__link" href="#faq">Questions</a></div>
        </nav>
        <div className="nav__actions">
          <a className="nav__link" href={githubUrl} target="_blank" rel="noreferrer">Read the code</a>
          <a className="btn btn--primary" href="/lab">Run the agent</a>
        </div>
        <button className="nav__toggle" type="button" aria-label="Open menu" aria-expanded="false"><svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg></button>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="hero hero--triptych" aria-label="Retry Receipt" data-enter="">
      <div className="wrap">
        <div className="hero-text hero__grid grid">
          <div className="hero__text span-3">
            <h1>AI retry lab for developers</h1>
            <p className="hero__lead">Run a desk-booking agent whose retry can write two SQLite rows while its answer cites one receipt; the fixed run reuses the request ID.</p>
            <p className="hero-hard-fact"><strong>2 rows</strong> in the ledger · <strong>1 receipt</strong> in the answer</p>
            <p className="rr-faq-link"><Image src="/assets/icons/github.svg" alt="" width={28} height={28} /><a className="link" href={githubUrl} target="_blank" rel="noreferrer">Read the code</a></p>
          </div>
          <div className="ly-collage span-6 start-4" role="img" aria-label="Duplicate booking rows, retry operation IDs and the agent answer">
            <div className="ly-collage__set">
              <div className="ly-piece rr-pos-a rr-mini rr-mini--panel">
                <div className="rr-mini-title">SQLite ledger</div>
                <div className="rr-mini-row">
                  <span className="mono">BK-7B1D6861</span>
                  <span>Desk A</span>
                  <span className="mono rr-mini-dim">21 Dec 10:00</span>
                </div>
                <div className="rr-mini-row rr-mini-row--alert">
                  <span className="mono">BK-9D9D8F95</span>
                  <span>Desk A</span>
                  <span className="mono rr-mini-dim">21 Dec 10:00</span>
                </div>
              </div>
              <div className="ly-piece rr-pos-b rr-mini rr-mini--panel">
                <div className="rr-mini-title">Operation IDs</div>
                <div className="rr-op-pair"><span>attempt 1</span><code>new ID</code></div>
                <div className="rr-op-pair rr-op-pair--bad"><span>attempt 2</span><code>another ID</code></div>
              </div>
              <div className="ly-piece rr-pos-c rr-fx-card" data-fx="fluted-glass" data-fx-seed="retry-hero-a" data-fx-params='{"ribWidth":38,"distortion":0.24,"highlight":0.08,"shadow":0.08,"calm":0.75,"clear":0.22,"speed":0.02}'>
                <div className="rr-mini rr-mini--answer">
                  <div className="rr-mini-title">Agent answer</div>
                  <p>“Receipt BK-9D9D8F95: Desk A booked for 2026-12-21T10:00:00Z.”</p>
                  <span className="rr-badge rr-badge--warn">One receipt cited</span>
                </div>
              </div>
            </div>
          </div>
          <div className="hero__cta span-3 start-10">
            <a className="btn btn--primary" href="/lab">Run the agent</a>
          </div>
        </div>
      </div>
    </section>
  );
}

const ledgerRows: Array<{ receipt: string; who: string; sub: string; time: string; tone: number }> = [
  { receipt: "BK-7B1D6861", time: "10:00", who: "BK-7B1D6861", sub: "Naive · Desk A · 2026-12-21T10:00:00Z", tone: 1 },
  { receipt: "BK-9D9D8F95", time: "10:00", who: "BK-9D9D8F95", sub: "Naive · Desk A · 2026-12-21T10:00:00Z", tone: 2 },
  { receipt: "BK-33A07CB5", time: "10:00", who: "BK-33A07CB5", sub: "Fixed · Desk A · 2026-12-21T10:00:00Z", tone: 3 },
  { receipt: "BK-8604681E", time: "10:00", who: "BK-8604681E", sub: "Naive · Desk A · 2027-01-15T10:00:00Z", tone: 4 },
  { receipt: "BK-07795A7D", time: "10:00", who: "BK-07795A7D", sub: "Naive · Desk A · 2027-01-15T10:00:00Z", tone: 5 },
  { receipt: "BK-1B91F5E2", time: "10:00", who: "BK-1B91F5E2", sub: "Fixed · Desk A · 2027-01-15T10:00:00Z", tone: 1 },
  { receipt: "BK-16CCA049", time: "09:30", who: "BK-16CCA049", sub: "Fixed · Desk B · 2027-02-03T09:30:00Z", tone: 2 },
  { receipt: "BK-09E9AF96", time: "14:30", who: "BK-09E9AF96", sub: "Fixed · Desk C · 2026-12-21T14:30:00Z", tone: 3 },
  { receipt: "BK-2433B7F1", time: "09:30", who: "BK-2433B7F1", sub: "Fixed · Desk B · 2026-12-21T09:30:00Z", tone: 4 },
  { receipt: "BK-89619585", time: "10:00", who: "BK-89619585", sub: "Naive · Desk A · 2026-12-21T10:00:00Z", tone: 5 },
  { receipt: "BK-92FC0C6A", time: "10:00", who: "BK-92FC0C6A", sub: "Naive · Desk A · 2026-12-21T10:00:00Z", tone: 1 },
];

function ProductSection() {
  return (
    <section className="section" id="product" aria-labelledby="product-h">
      <div className="wrap">
        <div className="grid rr-app-head">
          <h2 className="span-5" id="product-h">The agent answers; the ledger counts</h2>
          <p className="span-6 start-7 rr-app-lead">
            The harness loses the first acknowledgement after the booking commits, then retries once. The ledger below holds real rows written by this app.{" "}
            <a className="link" href="/lab">Run the agent</a>
          </p>
        </div>
        <div className="ui app fill" role="img" aria-label="The booking ledger beside the agent exchange of one run" data-ui-pause-host>
          <div className="app__pane app__pane--list">
            <div className="ui ui-panel ui-win" data-ui="window" data-open="Saved" data-work="Saved" data-done="Saved">
              <div className="ui-win__bar">
                <span className="ui-dots" aria-hidden="true"><i></i><i></i><i></i></span>
                <span className="ui-win__crumb"><b>Retry Receipt</b> <i>/</i> <b>Ledger</b></span>
                <span className="ui-spacer"></span>
              </div>
              <div className="ui-win__body">
                <nav className="ui-win__side" aria-hidden="true">
                  <span className="ui-win__nav is-on"><svg className="ui-icon" viewBox="0 0 16 16"><path d="M2.5 9h3l1 1.5h3l1-1.5h3"/><path d="M2.5 9 4 3.5h8L13.5 9v3.5h-11z"/></svg>Ledger<em>11</em></span>
                  <span className="ui-win__nav"><svg className="ui-icon" viewBox="0 0 16 16"><circle cx="8" cy="6" r="2.5"/><path d="M3.5 13.5c.6-2.3 2.4-3.5 4.5-3.5s3.9 1.2 4.5 3.5"/></svg>Naive<em>6</em></span>
                  <span className="ui-win__nav"><svg className="ui-icon" viewBox="0 0 16 16"><path d="m3.5 8.4 2.8 2.8 6.2-6.4"/></svg>Fixed<em>5</em></span>
                  <span className="ui-win__label">Desks</span>
                  <span className="ui-win__nav"><span className="ui-win__hash">#</span>Desk A</span>
                  <span className="ui-win__nav"><span className="ui-win__hash">#</span>Desk B</span>
                </nav>
                <div className="ui-win__main">
                  <div className="ui-win__cols" aria-hidden="true"><span>Receipt</span><span>Booking</span><span>State</span><span>Slot</span></div>
                  <ul className="ui-win__rows">
                    {ledgerRows.map((row) => (
                      <li className="ui-win__row" data-row key={row.receipt}>
                        <span className="ui-avatar" data-tone={row.tone}>{row.receipt.slice(3, 5)}</span>
                        <span className="ui-win__who">{row.who}</span>
                        <span className="ui-win__sub">{row.sub}</span>
                        <span className="ui-win__st" data-st>Saved</span>
                        <span className="ui-win__age">{row.time}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
          <div className="app__pane app__pane--open" data-ui-loop>
            <div className="ui ui-panel ui-chat" data-ui="chat">
              <div className="ui-head">
                <span className="ui-agent" aria-hidden="true"></span>
                <div className="ui-title">Desk-booking agent</div>
                <span className="ui-chat__online">REQ-6D7CF316</span>
                <span className="ui-spacer"></span>
              </div>
              <div className="ui-chat__body">
                <div className="ui-chat__day">20 December 2026</div>
                <div className="ui-msg ui-msg--me" data-chat-q>
                  <span className="ui-msg__text">Book Desk A tomorrow at 10:00</span>
                </div>
                <div className="ui-msg ui-msg--bot" data-chat-a>
                  <span className="ui-agent ui-msg__av" aria-hidden="true"></span>
                  <span className="ui-msg__col">
                    <span className="ui-chat__typing" aria-hidden="true"><i></i><i></i><i></i></span>
                    <span className="ui-chat__answer">Receipt <b>BK-9D9D8F95</b>: Desk A booked for 2026-12-21T10:00:00Z.</span>
                    <span className="ui-chat__srcs">
                      <span className="ui-chat__src"><svg className="ui-icon" viewBox="0 0 16 16"><path d="M4 2.5h5l3 3v8H4z"/><path d="M9 2.5v3h3"/></svg>reserveDesk &#123;&quot;desk&quot;:&quot;Desk A&quot;,&quot;slot&quot;:&quot;2026-12-21T10:00:00Z&quot;&#125;</span>
                    </span>
                  </span>
                </div>
              </div>
              <div className="ui-chat__input">
                <span className="ui-chat__ph">Ask the agent</span>
                <span className="ui-chat__send" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M8 13V3.5M3.8 7.5 8 3.3l4.2 4.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function TraceRow({ name, time, detail, width, tone = "", strong = false }: { name: string; time: string; detail?: string; width: string; tone?: string; strong?: boolean }) {
  return (
    <li className={`trace-row${strong ? " trace-row--strong" : ""}`}>
      <span className="trace-name mono">{name}</span>
      <span className="trace-track" aria-hidden="true"><span className={`trace-bar${tone ? ` trace-bar--${tone}` : ""}`} style={{ width }} /></span>
      <span className="trace-time mono">{time}</span>
      <span className="trace-detail">{detail ?? ""}</span>
    </li>
  );
}

function TraceSection() {
  return (
    <section className="section ground-inverse g2m" id="trace" data-moment="iris-opens" data-moment-opts='{"from":"base"}' aria-labelledby="trace-h">
      <div className="wrap">
        <div className="rr-g1">
          <div className="section-head">
            <h2 id="trace-h">The retry trace</h2>
            <p className="t-lead">One naive run, fault on, 20 December 2026. A single run on a free tier.</p>
          </div>
          <div className="trace-shell">
            <ol className="trace-tree" aria-label="Real Sentry span tree for the naive run, first spans">
              <TraceRow name="POST /api/book" time="38.6 s" width="100%" strong />
              <TraceRow name="invoke_agent desk-booking-agent" time="38.2 s" width="99%" detail="1,093 in · 126 out" strong />
              <TraceRow name="generate_content" time="11.9 s" width="31%" detail="486 in · 93 out" />
              <TraceRow name="execute_tool reserveDesk" time="7.3 ms" width="2%" strong />
            </ol>
          </div>
        </div>
        <div className="rr-g2">
          <div className="trace-shell">
            <ol className="trace-tree" aria-label="Real Sentry span tree for the naive run, the retry attempts inside the tool execution">
              <TraceRow name="reserveDesk attempt 1" time="2.7 ms" width="1.5%" tone="warn" detail="error · lost_acknowledgement · BK-7B1D6861" />
            <TraceRow name="sqlite reserve booking" time="0.8 ms" width="1%" detail="saved" />
            <TraceRow name="reserveDesk attempt 2" time="1.5 ms" width="1.5%" detail="BK-9D9D8F95" />
            <TraceRow name="sqlite reserve booking" time="0.4 ms" width="1%" detail="saved" />
            <TraceRow name="generate_content" time="26.3 s" width="68%" detail="607 in · 33 out" />
          </ol>
            <div className="trace-answer">
              <span className="t-label">Final answer</span>
              <p>“Receipt BK-9D9D8F95: Desk A booked for 2026-12-21T10:00:00Z.”</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function CompareSection() {
  const rows: Array<{ feature: string; naive: string; fixed: string }> = [
    { feature: "Retry operation ID", naive: "A new ID", fixed: "The request ID" },
    { feature: "Second write", naive: "Commits a second row", fixed: "Returns existing" },
    { feature: "Receipt the answer cites", naive: "BK-9D9D8F95, the second", fixed: "BK-33A07CB5, the first" },
  ];
  return (
    <section className="section g2m" id="compare" aria-labelledby="compare-h">
      <div className="wrap">
        <div className="rr-g1">
        <div className="section-head">
          <h2 id="compare-h">Retry identity compared</h2>
          <p className="t-lead">Naive mode gives the retry a new operation ID, so the second insert commits. Fixed mode reuses the request ID; the UNIQUE constraint returns the first booking. Both modes make two model calls.</p>
        </div>
        <div role="table" aria-label="Naive and fixed retry identity compared" className="cmp">
          <div role="row" className="cmp-row grid">
            <span role="columnheader" className="span-4 cmp-feature">One booking request</span>
            <span role="columnheader" className="span-4 start-5">Naive · new ID</span>
            <span role="columnheader" className="span-4 start-9">Fixed · same ID</span>
          </div>
          {rows.map((row) => (
            <div role="row" className="cmp-row grid" key={row.feature}>
              <span role="rowheader" className="span-4 cmp-feature">{row.feature}</span>
              <span role="cell" className="span-4 start-5"><span className="cmp-who" aria-hidden="true">Naive · </span>{row.naive}</span>
              <span role="cell" className="span-4 start-9"><span className="cmp-who" aria-hidden="true">Fixed · </span>{row.fixed}</span>
            </div>
          ))}
        </div>
        </div>
        <div className="rr-g2">
          <div className="cmp-row cmp-ledgers grid">
            <span className="span-4 cmp-feature">Rows in the ledger</span>
            <span className="span-4 start-5 cmp-ledgers__cell">
              <span className="cmp-who" aria-hidden="true">Naive · </span>
              <span className="cmp-ledger" role="img" aria-label="Naive mode: two rows for one booking, BK-7B1D6861 and BK-9D9D8F95, both Desk A on 2026-12-21 at 10:00 UTC">
                <span className="cmp-ledger__row cmp-ledger__row--head"><span>Receipt</span><span>Operation ID</span></span>
                <span className="cmp-ledger__row"><span className="mono">BK-7B1D6861</span><span className="mono cmp-ledger__op">attempt-01378390…</span></span>
                <span className="cmp-ledger__row cmp-ledger__row--dup"><span className="mono">BK-9D9D8F95</span><span className="mono cmp-ledger__op">attempt-24c7f0ca…</span></span>
                <span className="cmp-ledger__slot">both Desk A · 2026-12-21T10:00:00Z</span>
                <span className="cmp-ledger__count">2 rows, different operation IDs</span>
              </span>
            </span>
            <span className="span-4 start-9 cmp-ledgers__cell">
              <span className="cmp-who" aria-hidden="true">Fixed · </span>
              <span className="cmp-ledger" role="img" aria-label="Fixed mode: one row for one booking, BK-33A07CB5, Desk A on 2026-12-21 at 10:00 UTC">
                <span className="cmp-ledger__row cmp-ledger__row--head"><span>Receipt</span><span>Operation ID</span></span>
                <span className="cmp-ledger__row"><span className="mono">BK-33A07CB5</span><span className="mono cmp-ledger__op">REQ-BB320048</span></span>
                <span className="cmp-ledger__slot">Desk A · 2026-12-21T10:00:00Z</span>
                <span className="cmp-ledger__count">1 row — the retry returned it</span>
              </span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function TracingSection() {
  return (
    <section className="section g2m" id="tracing" aria-labelledby="tracing-h">
      <div className="wrap">
        <div className="grid grid--top">
          <div className="span-5">
            <h2 id="tracing-h">Sentry retry tracing</h2>
            <p>Agent Tracing records the agent, both model calls, the tool execution, every retry attempt and each SQLite write, with request and operation IDs as span attributes.</p>
            <ul className="rows rr-trace-attrs">
              <li><span className="rows__name mono">booking.request_id</span><span className="rows__value">one per request</span></li>
              <li><span className="rows__name mono">booking.operation_id</span><span className="rows__value">retry identity</span></li>
              <li><span className="rows__name mono">booking.result</span><span className="rows__value">saved · existing · lost_acknowledgement</span></li>
              <li><span className="rows__name mono">booking.outcome</span><span className="rows__value">booked · no_booking</span></li>
            </ul>
            <p className="t-small">Inputs and outputs are recorded, so use synthetic prompts only. Every run is appended to artifacts/runs.jsonl with its tokens, latency and trace ID.</p>
          </div>
          <div className="panel rr-diagram-panel span-6 start-7">
            <div className="trace-map" role="img" aria-label="Requests, model calls, tokens and SQLite writes flow into one Sentry trace">
              <div className="trace-tier trace-tier--sources">
                <div className="trace-node"><Image src="/assets/icons/nextjs.svg" alt="Next.js" width={64} height={64} /><span>requests</span></div>
                <div className="trace-node trace-node--wide"><Image src="/assets/icons/vercel-ai-sdk.svg" alt="Vercel AI SDK" width={150} height={40} /><span>model calls</span></div>
                <div className="trace-node"><Image src="/assets/icons/deepseek.svg" alt="DeepSeek" width={72} height={53} /><span>tokens</span></div>
              </div>
              <div className="trace-hub">
                <span className="mono">invoke_agent desk-booking-agent</span>
                <span className="mono">execute_tool reserveDesk</span>
              </div>
              <div className="trace-tier trace-tier--outputs">
                <div className="trace-node trace-node--wide"><Image src="/assets/icons/sqlite.svg" alt="SQLite" width={150} height={67} /><span>one span per write</span></div>
                <div className="trace-node"><Image src="/assets/icons/sentry.svg" alt="Sentry" width={64} height={57} /><span>one trace per request</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function FaqSection() {
  return (
    <section className="section" id="faq" aria-labelledby="faq-h">
      <div className="wrap">
        <div className="grid grid--top">
          <div className="span-5">
            <h2 id="faq-h">Questions</h2>
            <p className="rr-faq-link"><Image src="/assets/icons/github.svg" alt="" width={28} height={28} /><a className="link" href={githubUrl} target="_blank" rel="noreferrer">Read the code</a></p>
          </div>
          <div className="faq span-6 start-7">
            <div className="faq__item"><h3>Is the retry failure real or staged?</h3><p>Staged — the rows and spans are real.</p></div>
            <div className="faq__item"><h3>Do I need an API key?</h3><p>No. A deterministic parser runs the same tool without one.</p></div>
            <div className="faq__item"><h3>Does the fix cover every retry?</h3><p>Not alone. The request ID covers the retry inside one request; the lab’s intent mode also covers asking again.</p></div>
            <div className="faq__item"><h3>What does a retry run cost?</h3><p>$0 with the default free-tier model.</p></div>
            <div className="faq__item"><h3>Is the lab safe for real data?</h3><p>No — no login, a shared ledger, prompts recorded in Sentry. Use synthetic text.</p></div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <ProductSection />
        <TraceSection />
        <CompareSection />
        <TracingSection />
        <FaqSection />
      </main>

      <footer className="footer footer--statement closing g2m">
        <div className="wrap">
          <div className="closing__cta close--word">
            <div className="section-head--split">
              <div>
                <h2>Run the agent and count the rows</h2>
                <p className="t-lead">The hosted lab is shared and rate-limited; the source is on GitHub.</p>
              </div>
              <a className="btn btn--primary" href="/lab">Run the agent</a>
            </div>
            <p className="close__word" aria-hidden="true">Retry</p>
          </div>
          <div className="closing__links">
            <div className="grid">
              <div className="span-4 stack-4">
                <p className="footer__lede">A lab for one retry failure.</p>
                <p className="t-small">Source on GitHub; built for the DEV Sentry Agent Tracing Challenge, December 2026.</p>
              </div>
              <div className="footer__col span-2">
                <h3>Page</h3>
                <ul>
                  <li><a href="#product">Product</a></li>
                  <li><a href="#trace">Trace</a></li>
                  <li><a href="#compare">Compare</a></li>
                </ul>
              </div>
              <div className="footer__col span-2">
                <h3>Facts</h3>
                <ul>
                  <li><a href="#tracing">Tracing</a></li>
                  <li><a href="#faq">Questions</a></li>
                  <li><a href="/lab">Run the agent</a></li>
                </ul>
              </div>
              <div className="footer__col span-2">
                <h3>Lab</h3>
                <ul>
                  <li><a href="/lab">Run the agent</a></li>
                </ul>
              </div>
              <div className="footer__col span-2">
                <h3>Code</h3>
                <ul>
                  <li><a href={githubUrl} target="_blank" rel="noreferrer">Read the code</a></li>
                </ul>
              </div>
            </div>
            <div className="footer__legal">
              <span>© 2026 Retry Receipt. Product names and logos are trademarks of their owners.</span>
              <div className="socials"></div>
            </div>
          </div>
        </div>
      </footer>

      <nav className="actionbar" aria-label="Quick actions">
        <a className="btn btn--primary" href="/lab">Run the agent</a>
      </nav>
    </>
  );
}
