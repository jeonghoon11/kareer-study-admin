import { createVanillaExtractPlugin } from "@vanilla-extract/next-plugin";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["heic-decode"],
};

export default createVanillaExtractPlugin({
  unstable_turbopack: { mode: "on" },
})(nextConfig);
