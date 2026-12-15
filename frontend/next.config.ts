import type { NextConfig } from "next";

// Static site (AWS Amplify hosting). All family data comes from the API after login.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
