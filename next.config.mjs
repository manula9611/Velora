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
  async headers() {
    return [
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
