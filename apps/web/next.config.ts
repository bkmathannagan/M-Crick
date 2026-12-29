import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@m-crick/cricket-engine"],
  output: "standalone",
  async redirects() {
    return [
      {
        source: "/downloads/M-Crick-v0.1.0.apk",
        destination: "/api/download/apk",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
