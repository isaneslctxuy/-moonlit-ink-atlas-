import esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve("../demo-dist");
fs.mkdirSync(outDir, { recursive: true });

await esbuild.build({
  entryPoints: ["demo/demo-main.ts"],
  bundle: true,
  format: "iife",
  target: "es2020",
  treeShaking: true,
  minify: true,
  outfile: path.join(outDir, "demo.js")
});

fs.copyFileSync("demo/index.html", path.join(outDir, "index.html"));
fs.copyFileSync("styles.css", path.join(outDir, "styles.css"));
console.log(`Built GitHub Pages demo in ${outDir}`);
