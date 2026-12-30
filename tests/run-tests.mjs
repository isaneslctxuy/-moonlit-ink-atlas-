import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import esbuild from "esbuild";
import { zipSync, strToU8 } from "fflate";

const built = await esbuild.build({
  stdin: {
    contents: `
      export { validateTheme, getBuiltinThemes, isNearVermilion, sanitizeSealColor } from "./src/themes.ts";
      export { inspectThemePackZip } from "./src/zip-inspect.ts";
      export { computeGraphLayout } from "./src/layout-engine.ts";
      export { drawPosterChrome, drawPosterBackdrop, computePosterLayout, ganzhiYear } from "./src/poster-exporter.ts";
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

function cloneJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function makeStubCtx() {
  const calls = [];
  const ctx = {
    calls,
    fillStyle: "",
    strokeStyle: "",
    globalAlpha: 1,
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    clip() {},
    fill() {},
    stroke() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    translate() {},
    rect() {},
    fillRect() {
      calls.push(["fillRect"]);
    },
    strokeRect() {
      calls.push(["strokeRect"]);
    },
    fillText(text) {
      calls.push(["fillText", String(text)]);
    },
    measureText(text) {
      return { width: String(text).length * 8 };
    },
    createLinearGradient() {
      return { addColorStop() {} };
    }
  };
  return ctx;
}

function findProZip() {
  const candidates = [
    process.env.MOONLIT_INK_ATLAS_PRO_ZIP,
    path.resolve("tests/fixtures/Moonlit-Ink-Atlas-Pro-Theme-Pack-v1.zip"),
    path.resolve("../pro-pack/Moonlit-Ink-Atlas-Pro-Theme-Pack-v1.zip"),
    path.resolve("Moonlit-Ink-Atlas-Pro-Theme-Pack-v1.zip")
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

// 1. Validate both built-in free themes
const builtins = mod.getBuiltinThemes();
assert.equal(builtins.length, 2, "Expected 2 built-in free themes");
for (const t of builtins) {
  assert.equal(t.poster.colophon.showCreditByDefault, false, `Theme ${t.id} must default credit OFF`);
  assert.equal(t.schemaVersion, 1);
  assert.equal(t.v2.enabled, true, `Built-in ${t.id} should enable v2 atmosphere`);
}
const moonlit = builtins.find((t) => t.id === "free-moonlit-ink");
const xuan = builtins.find((t) => t.id === "free-xuan-paper");
assert.equal(moonlit.v2.armillary.enabled, true);
assert.equal(moonlit.v2.silverMoon, true);
assert.equal(moonlit.v2.mountains.enabled, false);
assert.equal(xuan.v2.mountains.enabled, true);
assert.equal(xuan.v2.silverMoon, false);
console.log(`PASS: Built-in free themes (${builtins.map((t) => t.id).join(", ")}) validated, showCreditByDefault=false`);

// 2. v1 theme without v2 blocks still validates and stays on v1 defaults when imported
const v1Raw = cloneJson("src/builtin-themes/free-moonlit-ink.json");
delete v1Raw.atmosphere.v2;
delete v1Raw.poster.v2;
const v1Imported = mod.validateTheme(v1Raw, { source: "vault" });
assert.equal(v1Imported.ok, true, v1Imported.ok ? "" : v1Imported.error);
assert.equal(v1Imported.theme.schemaVersion, 1);
assert.equal(v1Imported.theme.v2.enabled, false, "Imported v1 theme without v2 blocks must keep v1 rendering");
assert.equal(v1Imported.theme.poster.mounting, "v1");
const v1Builtin = mod.validateTheme(v1Raw, { source: "built-in" });
assert.equal(v1Builtin.ok, true);
assert.equal(v1Builtin.theme.v2.enabled, true, "Built-in theme without explicit v2 still receives showcase defaults");
console.log("PASS: v1 theme without v2 blocks validates; imported stays v1, built-in gets showcase defaults");

// 3. Invalid v2 values fall back cleanly
const badV2 = cloneJson("src/builtin-themes/free-xuan-paper.json");
badV2.atmosphere.v2 = {
  enabled: "yes",
  armillary: { enabled: true, plane: "spiral" },
  silverMoon: "nope",
  cloudMist: { enabled: true, opacity: 9 },
  mountains: { enabled: true, layers: 99, parallax: -4, mistBands: "maybe" },
  nodes: { tiered: 1 },
  links: { curved: true, bend: 12, segments: 7 },
  ripple: { enabled: true, span: 8 },
  particles: { kind: "lava", density: -2 }
};
badV2.poster.v2 = { mounting: "gold-leaf", colophonCalendar: "lunar" };
badV2.poster.sealColor = "#FF2200";
const badCheck = mod.validateTheme(badV2, { source: "built-in" });
assert.equal(badCheck.ok, true, "Invalid v2 values must not reject the theme");
assert.equal(badCheck.theme.v2.enabled, true);
assert.equal(badCheck.theme.v2.armillary.plane, "floor");
assert.equal(badCheck.theme.v2.cloudMist.opacity, 0.5);
assert.equal(badCheck.theme.v2.mountains.layers, 4);
assert.equal(badCheck.theme.v2.links.bend, 0.1);
assert.equal(badCheck.theme.v2.links.segments, 8);
assert.equal(badCheck.theme.v2.particles.kind, "mist");
assert.equal(badCheck.theme.poster.mounting, "handscroll-geshui");
assert.equal(badCheck.theme.poster.colophonCalendar, "both");
assert.equal(badCheck.theme.poster.sealColor, "#3C6E66");
assert.equal(mod.isNearVermilion("#FF2200"), true);
assert.equal(mod.sanitizeSealColor("#C41E3A"), "#4F6570");
console.log("PASS: Invalid v2 values fall back; vermilion seal colors are rejected");

// 4. Poster credit / seal gating via stubbed 2D context
assert.equal(mod.ganzhiYear(2026), "丙午");
const posterTheme = moonlit;
const layout = mod.computePosterLayout("16:9", "stele-rubbing");
const data = { nodes: [{}, {}], links: [{}], minTimestamp: 0, maxTimestamp: 1, folders: [] };
const baseOpts = {
  ratio: "16:9",
  title: "Moonlit Ink Blue",
  subtitle: "",
  showStats: true,
  includeCredit: false,
  outputFolder: "",
  lang: "en",
  mounting: "stele-rubbing",
  applyV2Mounting: true
};
const ctxOff = makeStubCtx();
mod.drawPosterBackdrop(ctxOff, posterTheme, layout, "stele-rubbing");
mod.drawPosterChrome(ctxOff, posterTheme, data, baseOpts, layout, "stele-rubbing");
const textsOff = ctxOff.calls.filter((c) => c[0] === "fillText").map((c) => c[1]);
assert.equal(textsOff.includes("Moonlit Ink Atlas"), false, "Credit must be absent when includeCredit is false");
assert.equal(textsOff.includes(posterTheme.poster.sealText), false, "Seal must be absent when includeCredit is false");
assert.equal(
  textsOff.some((t) => t === "月" || t === "映"),
  false,
  "Seal characters must not be drawn when includeCredit is false"
);

const ctxOn = makeStubCtx();
mod.drawPosterChrome(ctxOn, posterTheme, data, { ...baseOpts, includeCredit: true }, layout, "stele-rubbing");
const textsOn = ctxOn.calls.filter((c) => c[0] === "fillText").map((c) => c[1]);
assert.equal(textsOn.includes("Moonlit Ink Atlas"), true, "Credit must draw when includeCredit is true");
assert.equal(textsOn.includes("月"), true);
assert.equal(textsOn.includes("映"), true);
console.log("PASS: Poster seal and credit draw only when includeCredit is true");

// 5. Test ZIP importer security rejection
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

// 6. Optional real Pro ZIP pack (path supplied by env or local fixtures; never required on CI)
const realProZipPath = findProZip();
if (realProZipPath) {
  const realBytes = new Uint8Array(fs.readFileSync(realProZipPath));
  const realPlan = mod.inspectThemePackZip(realBytes);
  assert.equal(realPlan.themes.length, 10, `Expected 10 Pro themes, got ${realPlan.themes.length}`);
  assert.equal(realPlan.rejected.length, 0, `Unexpected rejections: ${JSON.stringify(realPlan.rejected)}`);
  for (const entry of realPlan.themes) {
    const parsed = JSON.parse(entry.content);
    const check = mod.validateTheme(parsed, { source: "vault" });
    assert.equal(check.ok, true, `Pro theme ${entry.id} failed validation`);
    assert.equal(check.theme.schemaVersion, 1);
    assert.equal(check.theme.v2.enabled, false, `Imported Pro theme ${entry.id} must keep v1 atmosphere by default`);
    assert.equal(check.theme.poster.mounting, "v1");
    assert.equal(check.theme.poster.colophon.showCreditByDefault, false);
  }
  console.log(
    `PASS: Real Pro ZIP imported ${realPlan.themes.length} themes (${realPlan.textures.length} overlay PNGs, skipped ${realPlan.skipped.length} docs, rejected 0)`
  );
} else {
  console.log("SKIP: Pro ZIP not found in env/fixtures; CI continues without the commercial pack");
}

// 7. Benchmark 3D layout for 3,000 notes + 9,000 links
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

// 8. Verify built main.js bundle size and security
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
