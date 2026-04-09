import type { NextConfig } from "next";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Allow large uploads through the proxy (images 20MB, videos 150MB)
  experimental: {
    serverActions: {
      bodySizeLimit: '150mb',
    },
    proxyClientMaxBodySize: 150 * 1024 * 1024, // 150MB — allow large video uploads through proxy
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${API_URL}/:path*`,
      },
    ];
  },
};

export default nextConfig;
