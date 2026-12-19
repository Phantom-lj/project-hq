import type { NextConfig } from "next";
const portfolio = process.env.NEXT_PUBLIC_PROJECT_HQ_MODE === "portfolio";
const repository = process.env.NEXT_PUBLIC_PORTFOLIO_GITHUB_URL ?? "";
const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_API_URL: portfolio ? "" : process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000",
    NEXT_PUBLIC_PORTFOLIO_GITHUB_URL: /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(repository) ? repository : "",
  },
  ...(portfolio ? { output: "export", images: { unoptimized: true } } : {}),
};
export default nextConfig;
