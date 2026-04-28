import type { NextConfig } from "next";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");
const S3_BUCKET = process.env.NEXT_PUBLIC_S3_BUCKET_NAME || "";
const S3_REGION = process.env.NEXT_PUBLIC_S3_REGION || "ap-south-1";

// Build S3 hostname patterns for Next.js <Image> remotePatterns
const s3Patterns = S3_BUCKET
  ? [
      // Virtual-hosted style: bucket.s3.region.amazonaws.com
      { protocol: "https" as const, hostname: `${S3_BUCKET}.s3.${S3_REGION}.amazonaws.com` },
      // us-east-1 legacy style: bucket.s3.amazonaws.com
      { protocol: "https" as const, hostname: `${S3_BUCKET}.s3.amazonaws.com` },
    ]
  : [
      // Wildcard fallback so any S3 bucket works during development
      { protocol: "https" as const, hostname: "*.s3.amazonaws.com" },
      { protocol: "https" as const, hostname: "*.s3.*.amazonaws.com" },
    ];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  compress: true,
  images: {
    remotePatterns: [
      ...s3Patterns,
      // Allow Supabase Storage URLs too (existing avatars etc.)
      { protocol: "https" as const, hostname: "*.supabase.co" },
    ],
  },
  experimental: {
    optimizePackageImports: ['@supabase/supabase-js', 'leaflet', 'react-leaflet'],
    serverActions: {
      bodySizeLimit: '150mb',
    },
    proxyClientMaxBodySize: 150 * 1024 * 1024,
    proxyTimeout: 300_000,
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${API_URL}/:path*`,
      },
      // Proxy static uploads served by FastAPI's StaticFiles mount
      {
        source: "/uploads/:path*",
        destination: `${API_URL}/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;
