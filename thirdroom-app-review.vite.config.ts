// Normal application configuration; only bind/dependency paths differ for local review.
import base from "./vite.config";
export default {
  ...base,
  build: { ...base.build, sourcemap: false, outDir: "/private/tmp/thirdroom-app-review-dist" },
  server: {
    ...base.server,
    host: "127.0.0.1",
    strictPort: true,
    fs: { allow: [__dirname, "/private/tmp/thirdroom-app-review-deps/node_modules"] },
  },
};
