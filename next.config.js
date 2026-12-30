/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // article files are read while pages render, so ship them with those pages
    outputFileTracingIncludes: {
      '/': ['./content/**/*', './public/photos.json'],
      '/articles': ['./content/**/*', './public/photos.json'],
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'a.espncdn.com',
        pathname: '/i/teamlogos/**',
      },
    ],
  },
}

module.exports = nextConfig
