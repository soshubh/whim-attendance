import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    webpackMemoryOptimizations: true,
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
