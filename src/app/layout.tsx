import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@seed-design/css/base.css";
import "@seed-design/css/recipes/action-button.css";
import "@seed-design/css/recipes/badge.css";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "취준스",
    template: "%s | 취준스",
  },
  description: "취준스 스터디의 기상·취준 인증을 함께 기록해요.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "취준스",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#3164ff",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" data-seed data-seed-color-mode="light-only">
      <body>{children}</body>
    </html>
  );
}
