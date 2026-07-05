/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // Product images come from arbitrary retailer CDNs; optimise nothing, proxy nothing.
    unoptimized: true,
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
  serverExternalPackages: ["@libsql/client"],
};

export default nextConfig;
