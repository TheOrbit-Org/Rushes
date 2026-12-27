const envUrl = process.env.NEXT_PUBLIC_APP_URL;
const siteUrl = envUrl && !envUrl.includes('localhost')
  ? envUrl.replace(/\/+$/, '')
  : 'https://rushes.theorbit.in';

/** @type {import('next-sitemap').IConfig} */
module.exports = {
  siteUrl,
  generateRobotsTxt: false, // We maintain a custom public/robots.txt
  sitemapSize: 7000,
  exclude: [
    '/admin*',
    '/test*',
    '/api/*',
    '/settings',
    '/messages*',
    '/profile',
    '/my-list',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
  ],
};
