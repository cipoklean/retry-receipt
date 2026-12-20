import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { dmMono, funnelDisplay, funnelSans } from "../fonts";
import KitScripts from "./kit-scripts";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: "Retry Receipt: AI retry lab for developers",
  description:
    "A desk-booking agent whose retry can write two SQLite rows while its answer cites one receipt, replayed with a stable request ID.",
  openGraph: {
    title: "Retry Receipt: AI retry lab for developers",
    description:
      "Run the agent, count the rows and inspect the Sentry trace of one retry failure.",
    siteName: "Retry Receipt",
    images: [{ url: "/share.jpg", width: 1200, height: 630, alt: "Retry Receipt ledger" }],
    type: "website",
  },
  icons: { icon: "/favicon.svg" },
  other: {
    "site-kind": "software",
    "page-type": "software",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f4f1e7",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-type="software"
      data-radius="soft"
      data-ground="sky"
      data-buttons="pill"
      data-motion=""
      className={`${funnelDisplay.variable} ${funnelSans.variable} ${dmMono.variable}`}
    >
      <body>
        <link rel="stylesheet" href="/assets/system.css" precedence="kit" />
        <link rel="stylesheet" href="/assets/ui/cards.css" precedence="kit" />
        <link rel="stylesheet" href="/assets/motion/motion.css" precedence="kit" />
        <link rel="stylesheet" href="/assets/backgrounds/backgrounds.css" precedence="kit" />
        <link rel="stylesheet" href="/assets/icons/icon.css" precedence="kit" />
        <link rel="stylesheet" href="/assets/ui/base.css" precedence="kit" />
        <link rel="stylesheet" href="/assets/ui/window/fragment.css" precedence="kit" />
        <link rel="stylesheet" href="/assets/ui/chat/fragment.css" precedence="kit" />
        <link rel="stylesheet" href="/assets/layout/layout.css" precedence="kit" />
        <link rel="stylesheet" href="/assets/moments/iris-opens/moment.css" precedence="kit" />
        <link rel="stylesheet" href="/rr-tokens.css" precedence="kit" />
        <link rel="stylesheet" href="/rr-page.css" precedence="kit" />
        <Script id="hero-enter" strategy="beforeInteractive">
          {`document.documentElement.classList.add('m-enter');setTimeout(()=>document.documentElement.classList.add('m-enter-done'),700)`}
        </Script>
        {children}
        <KitScripts />
      </body>
    </html>
  );
}
