/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // @noc/contracts e consumido a partir do dist (build antes do web).
  transpilePackages: ["@noc/contracts"],
};

export default nextConfig;
