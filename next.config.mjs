/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static HTML/JS/CSS only: no server, no API routes, nothing that can receive
  // a user's data. `next build` writes the site to out/.
  output: 'export',
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
  productionBrowserSourceMaps: false,
  trailingSlash: false,
  // keep Next from picking up lockfiles in parent folders
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
