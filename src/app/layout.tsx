import type { Metadata, Viewport } from "next";
import { Lato, Montserrat } from "next/font/google";
import "./globals.css";
import { isDemoMode } from "@/lib/env";
import { DemoBanner } from "@/components/app/DemoBanner";

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-montserrat",
  display: "swap",
});

const lato = Lato({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-lato",
  display: "swap",
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "GOAL-FORCE 2027 — Your Personal Goal Planner",
    template: "%s · GOAL-FORCE 2027",
  },
  description:
    "Set meaningful goals, build a practical plan, take action and track your progress. GOAL-FORCE 2027 is your personal goal planner for the year ahead.",
  applicationName: "GOAL-FORCE 2027",
  keywords: ["goal planner", "personal goals", "action plan", "2027 planner", "goal tracking", "weekly review"],
  authors: [{ name: "GOAL-FORCE" }],
  openGraph: {
    type: "website",
    siteName: "GOAL-FORCE 2027",
    title: "GOAL-FORCE 2027 — Your Personal Goal Planner",
    description: "Plan. Organise. Achieve. Set goals, build practical plans and track your progress.",
  },
  twitter: {
    card: "summary",
    title: "GOAL-FORCE 2027 — Your Personal Goal Planner",
    description: "Plan. Organise. Achieve. Set goals, build practical plans and track your progress.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#111111",
  colorScheme: "light",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${montserrat.variable} ${lato.variable}`}>
      <body className="min-h-dvh bg-sand font-body text-ink antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        {isDemoMode() ? <DemoBanner /> : null}
        {children}
      </body>
    </html>
  );
}
