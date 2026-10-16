import { createVanillaExtractPlugin } from "@vanilla-extract/next-plugin";
import { randomUUID } from "node:crypto";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_APP_VERSION: randomUUID() },
  serverExternalPackages: ["heic-decode"],
};

export default createVanillaExtractPlugin({
  unstable_turbopack: { mode: "on" },
})(nextConfig);
