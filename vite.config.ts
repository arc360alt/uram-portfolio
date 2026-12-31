import { defineConfig } from "vite";
import { config } from "./src/config.ts";

// pronouns.sbs sends no CORS headers, so the browser asks our own origin and
// the request is forwarded. vercel.json does the same job in production.
const proxy = {
  "/api/pronouns": {
    target: "https://www.pronouns.sbs",
    changeOrigin: true,
    rewrite: () => `/api/users/${config.pronounsUser}`,
  },
};

// Relative paths, so the build works at a domain root and under github.io/repo-name/.
export default defineConfig({ base: "./", server: { proxy }, preview: { proxy } });
