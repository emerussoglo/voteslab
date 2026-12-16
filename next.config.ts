import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return {
      beforeFiles: [{ source: '/admin', destination: '/dashboard/admin' }],
    };
  },
};

export default nextConfig;
