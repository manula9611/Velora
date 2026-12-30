export default {
  devIndicators: false,
  serverExternalPackages: [
    'postgres',
    'pg',
    '@google-cloud/cloud-sql-connector',
    'google-auth-library',
  ],
  poweredByHeader: false,
  experimental: { cpus: 2 },
  async rewrites() {
    // In development the same React tree runs under Next's fast refresh.
    return {
      beforeFiles:
        process.env.NODE_ENV === 'production' ? [{ source: '/', destination: '/cinema.html' }] : [],
    }
  },
  async headers() {
    return [
      {
        source: '/cinema/:asset*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/responsive/:asset*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
        ],
      },
      {
        source: '/wallet/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ]
  },
}
