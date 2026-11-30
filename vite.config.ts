import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  server: { port: 5190, strictPort: true },
  preview: { port: 5190 },
  build: {
    rollupOptions: {
      output: { manualChunks: { maplibre: ["maplibre-gl"], charts: ["recharts"], react: ["react", "react-dom", "react-router-dom"], three: ["three", "@react-three/fiber", "@react-three/drei"] } },
    },
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
  },
});
