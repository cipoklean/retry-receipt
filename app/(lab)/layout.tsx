import type { Metadata, Viewport } from "next";
import { dmMono, funnelDisplay, funnelSans } from "../fonts";

export const metadata: Metadata = {
  title: "Retry lab: run the desk-booking agent",
  description:
    "Run the desk-booking agent with a naive, fixed or intent retry identity and count the rows in the SQLite ledger.",
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f4f1e7",
};

export default function LabLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-buttons="pill"
      className={`${funnelDisplay.variable} ${funnelSans.variable} ${dmMono.variable}`}
    >
      <body>
        <link rel="stylesheet" href="/rr-lab.css" precedence="lab" />
        <link rel="stylesheet" href="/rr-tokens.css" precedence="lab" />
        {children}
      </body>
    </html>
  );
}
