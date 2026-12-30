import { unzipSync } from "fflate";
import { validateTheme } from "./themes";

const MAX_ZIP_ENTRIES = 200;
const MAX_TOTAL_BYTES = 32 * 1024 * 1024;
const MAX_JSON_BYTES = 256 * 1024;
const MAX_TEXTURE_BYTES = 2 * 1024 * 1024;

export interface ZipImportPlan {
  themes: Array<{ id: string; relPath: string; content: string }>;
  textures: Array<{ relPath: string; bytes: Uint8Array }>;
  skipped: string[];
  rejected: Array<{ path: string; reason: string }>;
}

const SKIP_BASENAMES = new Set(["readme.md", "readme.txt", "license", "license.txt", "license.md", "manifest.json"]);

export function cleanVaultPath(p: string): string {
  return p.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\/+|\/+$/g, "");
}

function isUnsafePath(rawPath: string): string | null {
  if (!rawPath || rawPath.startsWith("/") || rawPath.startsWith("\\")) {
    return "Absolute path is not allowed.";
  }
  if (rawPath.includes("\\")) {
    return "Backslash path separator is not allowed.";
  }
  const parts = rawPath.split("/");
  for (const part of parts) {
    if (part === "..") return "Path traversal (..) is not allowed.";
  }
  return null;
}

/**
 * Pure ZIP parser & security validator.
 * Supports `<theme-id>/theme.json` + `<theme-id>/overlay.png` (and optional top-level wrapper folder).
 */
export function inspectThemePackZip(zipBytes: Uint8Array): ZipImportPlan {
  const entries = unzipSync(zipBytes);
  const names = Object.keys(entries);
  if (names.length > MAX_ZIP_ENTRIES) {
    throw new Error(`ZIP archive has too many entries (${names.length} > ${MAX_ZIP_ENTRIES}).`);
  }

  const plan: ZipImportPlan = { themes: [], textures: [], skipped: [], rejected: [] };
  let totalBytes = 0;

  // Detect optional single top-level wrapper folder (e.g. Moonlit-Ink-Atlas-Pro-Theme-Pack-v1/)
  const nonMac = names.filter((n) => !n.startsWith("__MACOSX/") && !n.endsWith("/"));
  let stripPrefix = "";
  if (nonMac.length > 0) {
    const firstSeg = nonMac[0].split("/")[0];
    if (
      firstSeg &&
      firstSeg !== "themes" &&
      firstSeg !== "textures" &&
      !firstSeg.startsWith("pro-") &&
      !firstSeg.startsWith("free-") &&
      nonMac.every((n) => n.startsWith(`${firstSeg}/`))
    ) {
      stripPrefix = `${firstSeg}/`;
    }
  }

  const decoder = new TextDecoder("utf-8", { fatal: true });

  for (const rawName of names) {
    if (rawName.endsWith("/") || rawName.startsWith("__MACOSX/")) {
      continue;
    }

    const unsafe = isUnsafePath(rawName);
    if (unsafe) {
      plan.rejected.push({ path: rawName, reason: unsafe });
      continue;
    }

    const rel = stripPrefix && rawName.startsWith(stripPrefix) ? rawName.slice(stripPrefix.length) : rawName;
    const lowerRel = rel.toLowerCase();
    const baseName = lowerRel.split("/").pop() || "";

    if (baseName.startsWith(".") || SKIP_BASENAMES.has(baseName)) {
      plan.skipped.push(rel);
      continue;
    }

    const bytes = entries[rawName];
    totalBytes += bytes.byteLength;
    if (totalBytes > MAX_TOTAL_BYTES) {
      throw new Error("ZIP archive exceeds maximum uncompressed size (32 MiB).");
    }

    if (lowerRel.endsWith(".json")) {
      if (bytes.byteLength > MAX_JSON_BYTES) {
        plan.rejected.push({ path: rel, reason: "Theme JSON exceeds 256 KiB." });
        continue;
      }
      try {
        const text = decoder.decode(bytes);
        const parsed: unknown = JSON.parse(text);
        const check = validateTheme(parsed);
        if (!check.ok) {
          plan.rejected.push({ path: rel, reason: check.error });
          continue;
        }
        plan.themes.push({
          id: check.theme.id,
          relPath: `${check.theme.id}/theme.json`,
          content: text
        });
      } catch (err) {
        plan.rejected.push({ path: rel, reason: `Invalid JSON: ${String(err)}` });
      }
      continue;
    }

    if (lowerRel.endsWith(".png") || lowerRel.endsWith(".webp")) {
      if (bytes.byteLength > MAX_TEXTURE_BYTES) {
        plan.rejected.push({ path: rel, reason: "Texture exceeds 2 MiB." });
        continue;
      }
      plan.textures.push({ relPath: cleanVaultPath(rel), bytes });
      continue;
    }

    plan.rejected.push({ path: rel, reason: "Disallowed file extension." });
  }

  return plan;
}
