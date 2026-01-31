import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default defineConfig({
    plugins: [react(),
    nodePolyfills({
      // Include only what we need (optional but recommended)
      globals: {
        Buffer: true,
        process: true,
        global: true,
      },
      protocolImports: true,
    }),
    ],
    server: {
        host: '0.0.0.0',
        port: 80,
    },
    build: {
        outDir: "dist",
        target: 'es2020',
    },
});
