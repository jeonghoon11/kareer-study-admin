import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "카리어 취준스",
    short_name: "취준스",
    description: "취준스 스터디의 기상·취준 인증을 기록해요.",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f8f5",
    theme_color: "#176b4b",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
