import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const CONTROL_PLANE = process.env.BARE_SHIP_DEV_TARGET ?? "http://127.0.0.1:4600";

export default defineConfig({
  base: "/_bare_ship/",
  plugins: [react()],
  build: { outDir: "dist", sourcemap: false },
  server: { proxy: { "/_bare_ship/api": CONTROL_PLANE, "/_bare_ship/login": CONTROL_PLANE } },
});
