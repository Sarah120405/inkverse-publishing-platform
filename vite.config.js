import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { buildCsp, reportingEndpointsHeader } from "./csp.js";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiOrigin = env.VITE_API_URL || "http://localhost:3000";

  return {
    plugins: [react(), tailwindcss()],

    // `npm run dev`: relaxed only where Vite itself needs it
    server: {
      headers: {
        "Service-Worker-Allowed": "/",
        "Content-Security-Policy": buildCsp({
          dev: true,
          apiOrigin,
        }),
        "Reporting-Endpoints": reportingEndpointsHeader(apiOrigin),
      },
    },

    // `npm run build` then `npm run preview`: the strict policy, against the real production build
    preview: {
      headers: {
        "Service-Worker-Allowed": "/",
        "Content-Security-Policy": buildCsp({
          dev: false,
          apiOrigin,
        }),
        "Reporting-Endpoints": reportingEndpointsHeader(apiOrigin),
      },
    },
  };
});
