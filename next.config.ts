import type { NextConfig } from "next";
import { appOrigins } from "./server/origins";

const nextConfig: NextConfig = {
  distDir: ".next-fullstack",
  allowedDevOrigins: appOrigins(process.env.APP_ORIGIN).map(
    (origin) => new URL(origin).hostname,
  ),
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.API_ORIGIN || "http://127.0.0.1:4000"}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
