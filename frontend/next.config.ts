import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The whole site runs in the browser (wallet + chain reads), so it can be exported
  // as plain static files: `npm run build` writes them to out/. Any static host works.
  output: "export",
};

export default nextConfig;
