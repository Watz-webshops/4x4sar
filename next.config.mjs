/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['@electric-sql/pglite', 'pg', 'web-push'],
  experimental: { serverActions: { bodySizeLimit: '12mb' } },
};
export default nextConfig;
