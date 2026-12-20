import { DM_Mono, Funnel_Display, Funnel_Sans } from "next/font/google";

export const funnelDisplay = Funnel_Display({
  weight: "variable",
  variable: "--font-funnel-display",
  subsets: ["latin"],
  display: "swap",
});

export const funnelSans = Funnel_Sans({
  weight: "variable",
  variable: "--font-funnel-sans",
  subsets: ["latin"],
  display: "swap",
});

export const dmMono = DM_Mono({
  weight: ["400", "500"],
  variable: "--font-dm-mono",
  subsets: ["latin"],
  display: "swap",
});
