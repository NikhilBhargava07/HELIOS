// Build the learning dashboard into the existing static frontend.
//
// The output lands in frontend/js/learning/, which the current
// `aws s3 sync frontend/ ...` deploy already uploads, so shipping React does not
// change the deploy process. Source lives outside frontend/ so node_modules and
// .tsx sources are never synced to the bucket.

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "/js/learning/",
  build: {
    outDir: "../frontend/js/learning",
    emptyOutDir: true,
    // Fixed filenames instead of content hashes, so index.html can keep using the
    // ?v= cache-busting convention the other twelve scripts already use.
    rollupOptions: {
      input: "src/main.tsx",
      output: {
        entryFileNames: "learning.js",
        assetFileNames: "learning.[ext]",
        chunkFileNames: "learning-[name].js",
      },
    },
  },
});
