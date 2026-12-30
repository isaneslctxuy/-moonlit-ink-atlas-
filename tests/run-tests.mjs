import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import esbuild from "esbuild";
import { zipSync, strToU8 } from "fflate";

const built = await esbuild.build({
  stdin: {
    contents: `
      export { validateTheme, getBuiltinThemes } from "./src/themes.ts";
      export { inspectThemePackZip } from "./src/zip-importer.ts";
      export { computeGraphLayout } from "./src/layout-engine.ts";
    `,
    resolveDir: process.cwd(),
    loader: "ts"
  },
  bundle: true,
  format: "esm",
  platform: "node",
  write: false
});

const tmpFile = path.resolve("tests/.tmp-bundle.mjs");
fs.writeFileSync(tmpFile, built.outputFiles[0].text);
const mod = await import(`file://${tmpFile}`);
fs.unlinkSync(tmpFile);

// 1. Validate both built-in free themes
const builtins = mod.getBuiltinThemes();
assert.equal(builtins.length, 2, "Expected 2 built-in free themes");
for (const t of builtins) {
  assert.equal(t.poster.colophon.showCreditByDefault, false, `Theme ${t.id} must default credit OFF`);
}
console.log(`PASS: Built-in free themes (${builtins.map((t) => t.id).join(", ")}) validated, showCreditByDefault=false`);

// 2. Test ZIP importer security rejection
const badZip = zipSync({
  "README.md": strToU8("Pro pack readme"),
  "../evil-traversal.json": strToU8("{}"),
  "/etc/passwd": strToU8("root:x:0:0"),
  "pro-x/malicious.js": strToU8("alert(1)")
});
const badPlan = mod.inspectThemePackZip(badZip);
assert.equal(badPlan.skipped.length, 1);
assert.equal(badPlan.rejected.length, 3, "Should reject ../, /etc/passwd, and .js");
console.log("PASS: ZIP security rejection (../, /etc/passwd, .js)");

// 3. Test REAL Pro ZIP pack delivered by artist
const realProZipPath = path.resolve("../pro-pack/Moonlit-Ink-Atlas-Pro-Theme-Pack-v1.zip");
if (fs.existsSync(realProZipPath)) {
  const realBytes = new Uint8Array(fs.readFileSync(realProZipPath));
  const realPlan = mod.inspectThemePackZip(realBytes);
  assert.equal(realPlan.themes.length, 10, `Expected 10 Pro themes, got ${realPlan.themes.length}`);
  assert.equal(realPlan.rejected.length, 0, `Unexpected rejections: ${JSON.stringify(realPlan.rejected)}`);
  console.log(
    `PASS: Real Pro ZIP imported ${realPlan.themes.length} themes (${realPlan.textures.length} overlay PNGs, skipped ${realPlan.skipped.length} docs, rejected 0)`
  );
}

// 4. Benchmark 3D layout for 3,000 notes + 9,000 links
const N = 3000;
const folders = Array.from({ length: 12 }, (_, i) => `Folder-${i}`);
const nodes = Array.from({ length: N }, (_, i) => ({
  id: `${folders[i % 12]}/note-${i}.md`,
  title: `Note ${i}`,
  folder: folders[i % 12],
  tags: [],
  degree: 0,
  timestamp: 1700000000000 + i * 86400000,
  normTime: i / (N - 1),
  x: 0,
  y: 0,
  z: 0,
  clusterIndex: i % 12,
  isHub: false
}));
const links = [];
for (let i = 0; i < N * 3; i++) {
  const s = i % N;
  const t = (s + 1 + (i % 17)) % N;
  nodes[s].degree++;
  nodes[t].degree++;
  links.push({
    sourceIndex: s,
    targetIndex: t,
    sourceId: nodes[s].id,
    targetId: nodes[t].id,
    normTime: Math.max(nodes[s].normTime, nodes[t].normTime)
  });
}
const t0 = performance.now();
mod.computeGraphLayout({ nodes, links, minTimestamp: 0, maxTimestamp: 1, folders });
const dt = performance.now() - t0;
assert.ok(dt < 300, `Layout took too long: ${dt.toFixed(1)} ms`);
for (const n of nodes) {
  assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.z), "Non-finite coordinate");
}
console.log(`PASS: 3,000-note / 9,000-link 3D layout computed in ${dt.toFixed(1)} ms`);

// 5. Verify built main.js bundle size and security
if (fs.existsSync("main.js")) {
  const raw = fs.readFileSync("main.js", "utf8");
  const kb = Buffer.byteLength(raw, "utf8") / 1024;
  assert.ok(kb < 750, `main.js too large: ${kb.toFixed(1)} KB`);
  assert.ok(!/\beval\s*\(/.test(raw), "eval() found in main.js");
  assert.ok(!/\bnew\s+Function\s*\(/.test(raw), "new Function() found in main.js");
  assert.ok(!/createElement\s*\(\s*['"]script['"]\s*\)/.test(raw), "createElement('script') found in main.js");
  assert.ok(!/\.innerHTML\s*=/.test(raw), "innerHTML assignment found in main.js");
  console.log(`PASS: main.js bundle verified (${kb.toFixed(1)} KB, 0 forbidden patterns)`);
}

console.log("ALL PROJECT D TESTS PASSED.");
