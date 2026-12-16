import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/owner",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/owner/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/cleaner",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/cleaner/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
};

export default nextConfig;
