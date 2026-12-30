import esbuild from "esbuild";
import fs from "node:fs";
import process from "node:process";

const prod = process.argv[2] === "production";

const FORBIDDEN_PATTERNS = [
  { name: "eval()", re: /\beval\s*\(/ },
  { name: "new Function()", re: /\bnew\s+Function\s*\(/ },
  { name: "createElement('script')", re: /createElement\s*\(\s*['"]script['"]\s*\)/ },
  { name: "innerHTML assignment", re: /\.innerHTML\s*=/ }
];

const context = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: [
    "obsidian",
    "electron",
    "@codemirror/autocomplete",
    "@codemirror/collab",
    "@codemirror/commands",
    "@codemirror/language",
    "@codemirror/lint",
    "@codemirror/search",
    "@codemirror/state",
    "@codemirror/view",
    "@lezer/common",
    "@lezer/highlight",
    "@lezer/lr"
  ],
  format: "cjs",
  target: "es2020",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  minify: prod,
  outfile: "main.js"
});

if (prod) {
  await context.rebuild();
  const built = fs.readFileSync("main.js", "utf8");
  for (const { name, re } of FORBIDDEN_PATTERNS) {
    if (re.test(built)) {
      console.error(`Build audit failed: forbidden pattern ${name} detected in main.js`);
      process.exit(1);
    }
  }
  const kb = (Buffer.byteLength(built, "utf8") / 1024).toFixed(1);
  console.log(`Built main.js cleanly (${kb} KB) — 0 forbidden patterns.`);
  await context.dispose();
} else {
  await context.watch();
}
