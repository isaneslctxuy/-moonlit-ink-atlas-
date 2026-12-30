import { TFile } from "obsidian";
import type { App } from "obsidian";
import type { AtlasTheme } from "./types";
import { getBuiltinThemes, validateTheme } from "./themes";

function cleanVaultPath(p: string): string {
  return p.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\/+|\/+$/g, "");
}

function bytesToDataUrl(bytes: ArrayBuffer, ext: string): string {
  const mime = ext.toLowerCase() === "webp" ? "image/webp" : "image/png";
  const u8 = new Uint8Array(bytes);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < u8.length; i += chunk) {
    binary += String.fromCharCode(...u8.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

async function resolveVaultTexture(
  app: App,
  themeDir: string,
  rootPrefix: string,
  relPath: string | null
): Promise<string | null> {
  if (!relPath) return null;
  const cleanRel = relPath.replace(/^\/+/, "");
  const candidates = [
    cleanVaultPath(`${themeDir}/${cleanRel}`),
    cleanVaultPath(`${rootPrefix}/${cleanRel}`),
    cleanVaultPath(`${rootPrefix}/textures/${cleanRel}`)
  ];
  for (const path of candidates) {
    const file = app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) {
      const buf = await app.vault.readBinary(file);
      return bytesToDataUrl(buf, file.extension);
    }
  }
  return null;
}

export async function loadAllThemes(app: App, themesFolder: string): Promise<AtlasTheme[]> {
  const map = new Map<string, AtlasTheme>();
  for (const t of getBuiltinThemes()) {
    map.set(t.id, t);
  }

  const rootPrefix = cleanVaultPath(themesFolder);
  const files = app.vault.getFiles().filter(
    (f) => f.extension === "json" && f.path.startsWith(`${rootPrefix}/`) && !f.path.endsWith("/manifest.json")
  );

  for (const file of files) {
    try {
      const text = await app.vault.read(file);
      const parsed: unknown = JSON.parse(text);
      const check = validateTheme(parsed);
      if (!check.ok) continue;
      const themeDir = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/")) : rootPrefix;
      const theme: AtlasTheme = { ...check.theme, source: "vault" };
      theme.resolvedBgTextureUrl = await resolveVaultTexture(app, themeDir, rootPrefix, theme.scene.bgTexture);
      theme.resolvedPaperTextureUrl = await resolveVaultTexture(app, themeDir, rootPrefix, theme.poster.paperTexture);
      map.set(theme.id, theme);
    } catch {
      // Skip malformed JSON files gracefully
    }
  }

  return Array.from(map.values());
}
