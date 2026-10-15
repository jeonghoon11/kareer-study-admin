import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Providers } from "./providers";
import "@seed-design/css/base.css";
import "@seed-design/css/recipes/action-button.css";
import "@seed-design/css/recipes/badge.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://kareer-study-admin.vercel.app"),
  title: {
    default: "취준스",
    template: "%s | 취준스",
  },
  description: "카리어 취업 스터디 인증 사이트",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/app-icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "취준스",
  },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    url: "/",
    siteName: "취준스",
    title: "취준스",
    description: "카리어 취업 스터디 인증 사이트",
    images: [{
      url: "/og-image.png",
      width: 1200,
      height: 630,
      alt: "카리어 취업 스터디 취준스",
    }],
  },
  twitter: {
    card: "summary_large_image",
    title: "취준스",
    description: "카리어 취업 스터디 인증 사이트",
    images: ["/og-image.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#3164FF",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" data-seed data-seed-color-mode="light-only">
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
