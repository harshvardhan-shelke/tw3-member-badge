import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: { ignoreDuringBuilds: true },
  // The repo root also has a package.json (Hardhat); keep file tracing scoped to this app.
  outputFileTracingRoot: here,
  webpack: (config) => {
    // `viem/chains` is a barrel that includes a chain whose dependency (ox/tempo) uses a dynamic
    // import. It is never executed here (we only use Base / Base Sepolia); webpack just warns.
    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      { module: /node_modules[\\/]ox[\\/]_esm[\\/]tempo/, message: /Critical dependency/ },
    ];
    return config;
  },
};

export default nextConfig;
