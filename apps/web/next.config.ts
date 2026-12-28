import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@m-crick/cricket-engine"],
  output: "standalone",
};

export default nextConfig;
