import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

// Admin console (ADR-116). The page CSP needs a per-request nonce, so it is set in middleware;
// these static headers cover the rest. Scoped strictly to /admin and /api/admin.
const adminSecurityHeaders = [
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Content-Type-Options", value: "nosniff" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/admin/:path*", headers: adminSecurityHeaders },
      {
        source: "/api/admin/:path*",
        headers: [
          ...adminSecurityHeaders,
          { key: "Cache-Control", value: "no-store" },
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; frame-ancestors 'none'",
          },
        ],
      },
    ];
  },
  // SVGs are served as-is by next/image; allow them explicitly.
  images: {
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  // The project uses no symlinked packages; skipping symlink resolution avoids
  // unnecessary fs.readlink calls. See scripts/patch-readlink.cjs for the
  // accompanying Node 24 / Windows EISDIR workaround.
  webpack: (config) => {
    config.resolve.symlinks = false;
    return config;
  },
};

export default withNextIntl(nextConfig);
