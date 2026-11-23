import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // AI下書きのシステムプロンプト（fs で読む）を本番のバンドルに含める
  outputFileTracingIncludes: {
    "/*": ["./lib/prompts/**/*.md"],
  },
};

export default nextConfig;
