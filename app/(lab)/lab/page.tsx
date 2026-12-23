import Link from "next/link";
import RetryReceiptDemo from "../../retry-receipt-demo";

const githubUrl = "https://github.com/cipoklean/retry-receipt";

export default function LabPage() {
  return (
    <>
      <header className="lab-bar">
        <Link className="lab-bar__home" href="/">
          <span className="lab-mark" aria-hidden="true">R</span>
          Retry Receipt
        </Link>
        <a className="lab-bar__code" href={githubUrl} target="_blank" rel="noreferrer">Read the code</a>
      </header>
      <main className="lab-main">
        <h1>Retry lab</h1>
        <p className="lab-intro">
          Run the desk-booking agent with a naive, fixed or intent retry identity, then count the rows it wrote in the SQLite ledger.
        </p>
        <p className="lab-notice">
          The fault (losing the first acknowledgement after the commit) and the single retry are injected by the harness, not by the model.
        </p>
        <p className="lab-notice">
          Prompts and replies are recorded for tracing, so use synthetic text only. You see only your own conversation&apos;s rows. The hosted lab limits runs.
        </p>
        <RetryReceiptDemo />
      </main>
    </>
  );
}
