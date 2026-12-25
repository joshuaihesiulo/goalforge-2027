import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // PGlite loads WASM via native Node fs URLs; keep it external so keyless demo
  // mode works under Turbopack builds.
  serverExternalPackages: ["@electric-sql/pglite", "firebase-admin"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
