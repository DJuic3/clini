import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@clini_voice_ai/shared'],
  async rewrites() {
    const apiOrigin = process.env.API_PROXY_TARGET || 'http://127.0.0.1:4000';
    return [
      {
        source: '/backend/:path*',
        destination: `${apiOrigin}/:path*`,
      },
    ];
  },
};

export default nextConfig;
