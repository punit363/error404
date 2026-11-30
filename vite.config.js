import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        shop: resolve(import.meta.dirname, "index.html"),
        missing: resolve(import.meta.dirname, "404.html"),
        checkout: resolve(import.meta.dirname, "checkout/index.html"),
      },
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/three/examples/"))
            return "graphics-addons";
          if (id.includes("/node_modules/three/")) return "graphics";
          if (id.includes("/node_modules/gsap/")) return "motion";
        },
      },
    },
  },
});
