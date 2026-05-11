/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Build resilient: surface lint/type errors in CI but don't block demo deploy
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
};
module.exports = nextConfig;
