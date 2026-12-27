import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: {
    webpackMemoryOptimizations: true,
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
