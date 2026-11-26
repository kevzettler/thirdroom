import fs from "node:fs";
import path from "node:path";
const root = path.dirname(new URL(import.meta.url).pathname);
const deps = process.env.MANIFOLD_REVIEW_DEPS || "/private/tmp/manifold-review-deps";
const manifest = JSON.parse(fs.readFileSync(`${deps}/package.json`, "utf8"));
export default {
  css:{postcss:{plugins:[]}},
  root, appType: "mpa", publicDir: "public",
  resolve: { alias: Object.fromEntries(Object.keys(manifest.dependencies).map(name => [name, `${deps}/node_modules/${name}`])), dedupe:["three","bitecs"] },
  server: { host:"127.0.0.1", port:3001, strictPort:true, hmr:false, fs:{allow:[root,deps]}, headers:{"Cross-Origin-Opener-Policy":"same-origin","Cross-Origin-Embedder-Policy":"require-corp"} },
  plugins: [{name:"local-detect-gpu-assets",configureServer(server) {
    server.middlewares.use("/detect-gpu-benchmarks", (req,res,next) => {
      const name = path.basename((req.url || "").split("?")[0]);
      if(!name.endsWith(".json")) return next();
      const file = `${deps}/node_modules/detect-gpu/dist/benchmarks/${name}`;
      if(!fs.existsSync(file)) return next();
      res.setHeader("Content-Type","application/json"); res.end(fs.readFileSync(file));
    });
  }}],
  worker:{format:"es"},
  define:{"import.meta.vitest":"undefined"},
  build:{target:"es2022",outDir:"/private/tmp/manifold-review-dist",emptyOutDir:true,rollupOptions:{input:path.join(root,"examples/manifold-review/index.html")}}
};
