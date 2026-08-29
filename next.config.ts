import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.GNSRL_SELF_HOSTED === "1" ? "standalone" : undefined,
  turbopack: {
    root: process.cwd(),
  },
  serverExternalPackages: ["pdfkit", "sharp"],
};

export default nextConfig;
