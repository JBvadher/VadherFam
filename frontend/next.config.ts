import type { NextConfig } from "next";

// Static site (GitHub Pages at /VadherFam). All family data comes from the AWS API after login.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
};

export default nextConfig;
