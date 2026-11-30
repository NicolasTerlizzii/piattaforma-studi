import type { NextConfig } from "next";

// App personale con login: quasi ogni pagina dipende dall'utente,
// quindi usiamo il rendering dinamico classico (niente cacheComponents).
const nextConfig: NextConfig = {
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
