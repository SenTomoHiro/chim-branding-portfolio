import type { NextConfig } from "next";

const basePath = process.env.BUILD_TARGET === "server" ? "" : (process.env.NEXT_PUBLIC_BASE_PATH || "");
const isStaticExport = process.env.BUILD_TARGET === "pages" || process.env.BUILD_TARGET === "server";

const nextConfig: NextConfig = {
  ...(isStaticExport ? { output: "export" as const, basePath, trailingSlash: true } : {}),
  images: {
    unoptimized: isStaticExport,
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
    qualities: [70, 80, 90],
    localPatterns: [{ pathname: "/media/**" }],
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "localhost" },
      { protocol: "http", hostname: "127.0.0.1" },
    ],
  },
};

export default nextConfig;
