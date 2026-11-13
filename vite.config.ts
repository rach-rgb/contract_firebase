/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig(({ command, mode }) => {
  // Without a site key, src/lib/firebase.ts silently skips App Check and the
  // deployed app would call Gemini unprotected. Fail the production build instead.
  if (command === "build" && mode === "production") {
    const env = loadEnv(mode, ".", "VITE_");
    if (!env.VITE_APP_CHECK_SITE_KEY) {
      throw new Error(
        "VITE_APP_CHECK_SITE_KEY is required for production builds (App Check would be disabled). " +
          "Set it in .env or the CI secrets.",
      );
    }
  }
  return {
    plugins: [react()],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    test: { include: ["test/**/*.test.ts"] },
  };
});
