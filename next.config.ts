import type { NextConfig } from "next";

type RemotePattern = NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]>[number];

// Allow images served by the Strapi instance configured in STRAPI_URL (for example Railway).
function strapiImagePattern(): RemotePattern[] {
  if (!process.env.STRAPI_URL) return [];
  const url = new URL(process.env.STRAPI_URL);
  return [
    {
      protocol: url.protocol === "https:" ? "https" : "http",
      hostname: url.hostname,
      port: url.port,
      pathname: "/uploads/**",
    },
  ];
}

const nextConfig: NextConfig = {
  images: {
    formats: ['image/avif', 'image/webp'],
    dangerouslyAllowLocalIP: process.env.NODE_ENV === "development",
    remotePatterns: [
      { protocol: "http", hostname: "localhost", port: "1337" },
      { protocol: "http", hostname: "127.0.0.1", port: "1337" },
      ...strapiImagePattern(),
    ],
  },
};

export default nextConfig;
