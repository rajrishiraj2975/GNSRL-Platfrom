import type { Metadata } from "next";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/manrope/wght.css";
import "./globals.css";

const deployedHost =
  process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (deployedHost ? `https://${deployedHost}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "GNSRL | GenNeuroSociety Research Lab",
  description: "An interdisciplinary research community exploring neuroscience, AI, technology and society.",
  openGraph: {
    title: "GNSRL | Explore the mind. Shape what comes next.",
    description: "An interdisciplinary research community exploring neuroscience, AI, technology and society.",
    type: "website",
    images: [{ url: "/images/shared/social/gnsrl-social-preview.png", width: 1200, height: 630, alt: "GNSRL neural research network" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "GNSRL | Explore the mind. Shape what comes next.",
    description: "An interdisciplinary research community exploring neuroscience, AI, technology and society.",
    images: ["/images/shared/social/gnsrl-social-preview.png"],
  },
};

const RootLayout = ({ children }: Readonly<{ children: React.ReactNode }>) => (
  <html lang="en"><body>{children}</body></html>
);

export default RootLayout;
