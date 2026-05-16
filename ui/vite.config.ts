import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
    plugins: [react()],
    build: {
        rollupOptions: {
            maxParallelFileOps: 64,
        },
    },
    server: {
        port: 80,
    }
});
