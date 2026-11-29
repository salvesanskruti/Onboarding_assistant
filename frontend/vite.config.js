import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev: proxies /api to the existing Express backend (npm start -> :3000)
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { "/api": "http://localhost:3000" } },
});
