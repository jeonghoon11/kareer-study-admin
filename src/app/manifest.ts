import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "카리어 취준스",
    short_name: "취준스",
    description: "카리어 취업 스터디 인증 사이트",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f8f5",
    theme_color: "#3164FF",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
