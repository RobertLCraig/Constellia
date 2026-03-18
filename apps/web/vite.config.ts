import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // "module" and "browser" are Vite 6 defaults; add "default" so the
    // resolver picks the JS default entry when a nested export condition
    // object contains both "types" (TS) and "default" (JS) — e.g. @noble/curves.
    conditions: ["browser", "module", "import", "default"],
    alias: {
      "@constellia/shared": path.resolve(__dirname, "../../packages/shared/src/index.ts"),
      "@constellia/crypto": path.resolve(__dirname, "../../packages/crypto/src/index.ts"),
      "@constellia/api-client": path.resolve(__dirname, "../../packages/api-client/src/index.ts"),
      "@constellia/ui": path.resolve(__dirname, "../../packages/ui/src/index.ts"),
      "@constellia/theme": path.resolve(__dirname, "../../packages/theme/src/index.ts"),
      "@constellia/i18n": path.resolve(__dirname, "../../packages/i18n/src/index.ts"),
      "@constellia/accessibility": path.resolve(__dirname, "../../packages/accessibility/src/index.ts"),
    },
  },
  // Force esbuild to pre-bundle @noble/* subpath imports.
  // Vite 6's module resolver mishandles @noble/curves' nested conditional
  // exports (import → { types, default }). Pre-bundling bypasses that path.
  optimizeDeps: {
    include: [
      "@noble/curves/ed25519",
      "@noble/hashes/hkdf",
      "@noble/hashes/sha256",
      "@noble/hashes/hmac",
      "@noble/hashes/utils",
    ],
  },
  server: {
    port: 5173,
    watch: {
      usePolling: true,
    },
    // In Docker, the server is at "server:3000" via compose networking.
    // Outside Docker, it's at "localhost:3000". The env var allows overriding.
    proxy: {
      "/api": {
        target: process.env.VITE_DEV_PROXY_TARGET ?? "http://localhost:3000",
        changeOrigin: true,
      },
      "/ws": {
        target: process.env.VITE_DEV_PROXY_TARGET?.replace("http", "ws") ?? "ws://localhost:3000",
        ws: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: true,
  },
});
