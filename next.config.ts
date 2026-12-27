import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: { position: "bottom-right" },
  experimental: {
    webpackMemoryOptimizations: true,
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
