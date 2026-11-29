import type { Metadata } from "next";
import "./globals.css";

const SITE_URL = "https://off-my-chest-nine.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Off My Chest — Anonymous Safe Space to Be Heard",
  description:
    "A quiet, judgment-free sanctuary for anyone going through depression, anxiety, or loneliness. Share what hurts anonymously and receive genuine warmth—only revealing your identity if you choose to connect.",
  keywords: [
    "off my chest",
    "anonymous mental health support",
    "vent anonymously",
    "someone to talk to",
    "anxiety support",
    "depression safe space",
    "anonymous listener",
    "mental health community",
  ],
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Off My Chest",
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    title: "Off My Chest — Leave the Heavy Things Here",
    description:
      "You don't have to pretend you're okay here. Share what you're carrying anonymously and let someone kind listen—without revealing your identity until you choose to connect.",
    siteName: "Off My Chest",
    images: [{ url: "/icon.svg", width: 512, height: 512, alt: "Off My Chest" }],
  },
  twitter: {
    card: "summary",
    title: "Off My Chest — Leave the Heavy Things Here",
    description:
      "A quiet, anonymous sanctuary to write what hurts and be heard with warmth.",
    images: ["/icon.svg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Off My Chest",
    url: SITE_URL,
    applicationCategory: "LifestyleApplication",
    operatingSystem: "Any",
    description:
      "An anonymous, judgment-free sanctuary where people going through tough times can share what they feel and receive genuine human support.",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };

  return (
    <html lang="en" className="h-full antialiased dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Caveat:wght@400;500;600&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=DM+Sans:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-[#110d14] text-[#f4ebe1] selection:bg-[#e5988b]/30">
        {children}
      </body>
    </html>
  );
}
