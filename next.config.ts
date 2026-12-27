import type { NextConfig } from "next";

type RemotePattern = NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]>[number];

// Allow images served by the Strapi instance configured in STRAPI_URL (https://cms.elsomediadev.cl in production).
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
  // The hero backgrounds are named by their content (scripts/hero-assets.mjs: <phase>-<width>.<hash>.webp), so they can be cached for a year;
  // the sprites next to them keep fixed names and Next's default for /public (max-age=0).
  async headers() {
    return [
      {
        source: "/hero/marea/:file((?:day|tarde|night)-\\d+\\.[0-9a-f]{8}\\.webp)",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // The kitchen walls and their tiles are named the same way (scripts/kitchen-assets.mjs: <name>.<hash>.avif|webp).
      {
        source: "/interior/cocina/:file(.+\\.[0-9a-f]{8}\\.(?:avif|webp))",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // And the room's (scripts/room-assets.mjs).
      {
        source: "/interior/habitacion/:file(.+\\.[0-9a-f]{8}\\.(?:avif|webp))",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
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
