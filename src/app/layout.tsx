import type { Metadata } from "next";
import "./globals.css";

const SITE_URL = "https://offmychest-safe.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Off My Chest — Let It Float",
  description:
    "A quiet, anonymous sanctuary in the sky for anyone going through depression, anxiety, or loneliness. Release what hurts into the clouds and let someone kind comfort you.",
  keywords: [
    "off my chest",
    "anonymous mental health support",
    "vent anonymously",
    "someone to talk to",
    "anxiety support",
    "depression safe space",
    "anonymous listener",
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
    title: "Off My Chest — Let It Float",
    description:
      "Tap any cloud to read a stranger's thought, or release your own anonymously into the sky.",
    siteName: "Off My Chest",
    images: [{ url: "/icon.svg", width: 512, height: 512, alt: "Off My Chest" }],
  },
  twitter: {
    card: "summary",
    title: "Off My Chest — Let It Float",
    description:
      "Tap any cloud to read a stranger's thought, or release your own anonymously into the sky.",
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
          href="https://fonts.googleapis.com/css2?family=Caveat:wght@500;600;700&family=Inter:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="h-full w-full overflow-hidden bg-black text-[#F1F4F8] selection:bg-white/20">
        {children}
      </body>
    </html>
  );
}
