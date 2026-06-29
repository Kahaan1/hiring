/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // playwright-core is only used server-side in the agent browse tool.
    serverComponentsExternalPackages: ["playwright-core"],
  },
};

export default nextConfig;
