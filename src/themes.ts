import type { App, TFile } from "obsidian";
import type { AtlasTheme, NodeStyle, PosterFrameStyle } from "./types";
import freeXuanPaperRaw from "./builtin-themes/free-xuan-paper.json";
import freeMoonlitInkRaw from "./builtin-themes/free-moonlit-ink.json";

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isHex(v: unknown): v is string {
  return typeof v === "string" && HEX_RE.test(v);
}

function isNum(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
}

function isSafeRelTexture(v: unknown): v is string | null {
  if (v === null || v === undefined || v === "") return true;
  if (typeof v !== "string") return false;
  if (v.includes("..") || v.startsWith("/") || v.includes("\\") || /^https?:/i.test(v)) return false;
  return /\.(png|webp)$/i.test(v);
}

function cleanVaultPath(p: string): string {
  return p.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\/+|\/+$/g, "");
}

function mapAtmosphereToNodeStyle(style: unknown): NodeStyle {
  if (style === "xuan-ink") return "ink-drop";
  if (style === "mineral-landscape") return "mineral-gem";
  if (style === "stone-rubbing") return "woodblock-dot";
  return "celestial-star";
}

function mapPosterFrameStyle(frame: unknown): PosterFrameStyle {
  if (frame === "xuan-scroll" || frame === "scroll-margin") return "scroll-margin";
  if (frame === "stone-stele" || frame === "stele-border") return "stele-border";
  if (frame === "minimal-museum" || frame === "minimal-plate") return "minimal-plate";
  return "double-hairline";
}

/**
 * Validates and normalizes canonical v1 theme JSON (palette / atmosphere / poster format).
 */
export function validateTheme(raw: unknown): { ok: true; theme: AtlasTheme } | { ok: false; error: string } {
  if (!isObj(raw)) return { ok: false, error: "Theme must be a JSON object." };
  if (raw.schemaVersion !== 1) return { ok: false, error: "schemaVersion must be 1." };
  if (typeof raw.id !== "string" || !ID_RE.test(raw.id)) {
    return { ok: false, error: "Invalid theme id (must be lowercase kebab-case)." };
  }
  if (raw.mode !== "light" && raw.mode !== "dark") return { ok: false, error: "Invalid mode." };
  if (typeof raw.name !== "string" || typeof raw.nameZh !== "string") {
    return { ok: false, error: "Missing name / nameZh." };
  }
  if (typeof raw.description !== "string" || typeof raw.descriptionZh !== "string") {
    return { ok: false, error: "Missing description / descriptionZh." };
  }

  const pal = raw.palette;
  const atm = raw.atmosphere;
  const pos = raw.poster;

  if (!isObj(pal)) return { ok: false, error: "Missing palette block." };
  if (
    !isHex(pal.bgTop) ||
    !isHex(pal.bgBottom) ||
    !isHex(pal.fogColor) ||
    !isHex(pal.nodePrimary) ||
    !isHex(pal.nodeSecondary) ||
    !isHex(pal.nodeHub) ||
    !isHex(pal.nodeHighlight) ||
    !isHex(pal.edgeColor) ||
    !isHex(pal.edgeHighlight) ||
    !isHex(pal.dustColor) ||
    !isHex(pal.orbitRingColor) ||
    !isHex(pal.labelColor) ||
    !isHex(pal.hudText) ||
    !isHex(pal.hudAccent)
  ) {
    return { ok: false, error: "Invalid hex color in palette." };
  }
  if (!Array.isArray(pal.clusterPalette) || pal.clusterPalette.length === 0 || !pal.clusterPalette.every(isHex)) {
    return { ok: false, error: "Invalid palette.clusterPalette." };
  }
  if (!isNum(pal.fogDensity, 0, 0.05) || !isNum(pal.edgeOpacity, 0, 1) || !isNum(pal.dustOpacity, 0, 1)) {
    return { ok: false, error: "Invalid numeric density/opacity in palette." };
  }

  if (!isObj(atm)) return { ok: false, error: "Missing atmosphere block." };
  if (!isNum(atm.nodeScale, 0.4, 2.5) || !isNum(atm.dustDensity, 0, 1)) {
    return { ok: false, error: "Invalid atmosphere numeric parameters." };
  }

  if (!isObj(pos)) return { ok: false, error: "Missing poster block." };
  if (
    !isHex(pos.matColor) ||
    !isHex(pos.borderColor) ||
    !isHex(pos.innerRuleColor) ||
    !isHex(pos.titleColor) ||
    !isHex(pos.subtitleColor)
  ) {
    return { ok: false, error: "Invalid hex color in poster block." };
  }
  if (!isSafeRelTexture(pos.overlayFile)) {
    return { ok: false, error: "Unsafe poster.overlayFile path." };
  }

  const overlayFile = typeof pos.overlayFile === "string" && pos.overlayFile.trim() ? pos.overlayFile.trim() : null;
  const ringOpacity = typeof pal.orbitRingOpacity === "number" ? pal.orbitRingOpacity : 0.18;
  const showRings = Boolean(atm.showCelestialRings) && ringOpacity > 0;
  const dustCount = Math.round(Number(atm.dustDensity) * 420);
  const inkHalo = typeof atm.inkHalo === "number" ? atm.inkHalo : 0.5;
  const labelBg = typeof pal.labelBg === "string" ? pal.labelBg : "rgba(20, 28, 36, 0.82)";
  const hudBorder = typeof pal.hudBorder === "string" ? pal.hudBorder : "rgba(183, 201, 217, 0.24)";

  const theme: AtlasTheme = {
    schemaVersion: 1,
    id: raw.id,
    tier: raw.id.startsWith("pro-") ? "pro" : "free",
    name: { en: raw.name, zh: raw.nameZh },
    subtitle: { en: raw.description, zh: raw.descriptionZh },
    mode: raw.mode,
    scene: {
      backgroundTop: pal.bgTop,
      backgroundBottom: pal.bgBottom,
      fogColor: pal.fogColor,
      fogDensity: pal.fogDensity,
      bgTexture: overlayFile,
      bgTextureOpacity: overlayFile ? 0.18 : 0,
      ambientGlowColor: pal.nodeHighlight,
      ambientGlowOpacity: 0.16
    },
    celestial: {
      enabled: showRings || raw.mode === "dark",
      ringCount: showRings ? 4 : 0,
      ringColor: pal.orbitRingColor,
      ringOpacity,
      meridianCount: showRings ? 12 : 0,
      meridianOpacity: ringOpacity * 0.45,
      moonEmblem: {
        enabled: showRings,
        style: raw.mode === "dark" ? "crescent" : "seal-ring",
        color: pal.nodeHub,
        opacity: raw.mode === "dark" ? 0.82 : 0.42
      },
      dustParticles: {
        enabled: dustCount > 0 && pal.dustOpacity > 0,
        count: dustCount,
        color: pal.dustColor,
        opacity: pal.dustOpacity,
        size: 1.5
      }
    },
    nodes: {
      baseColor: pal.nodePrimary,
      hubColor: pal.nodeHub,
      orphanColor: pal.nodeSecondary,
      clusterPalette: pal.clusterPalette as string[],
      haloColor: pal.nodeHighlight,
      haloOpacity: Math.min(0.6, inkHalo * 0.52),
      baseSize: 3.2 * atm.nodeScale,
      hubScaleMax: 2.35,
      style: mapAtmosphereToNodeStyle(atm.style)
    },
    links: {
      color: pal.edgeColor,
      highlightColor: pal.edgeHighlight,
      opacity: pal.edgeOpacity,
      highlightOpacity: 0.86
    },
    labels: {
      textColor: pal.labelColor,
      mutedColor: pos.subtitleColor,
      pillBg: labelBg,
      pillBorder: hudBorder,
      fontFamily: "serif"
    },
    timeline: {
      revealGlowColor: pal.nodeHighlight,
      trailFadeMs: 700
    },
    poster: {
      paperColor: pos.matColor,
      paperTexture: overlayFile,
      paperTextureOpacity: overlayFile ? 0.28 : 0,
      frameStyle: mapPosterFrameStyle(pos.frameStyle),
      borderColor: pos.borderColor,
      accentColor: pal.hudAccent,
      titleColor: pos.titleColor,
      metaColor: pos.subtitleColor,
      supportedRatios: ["16:9", "3:4", "1:1"],
      colophon: {
        defaultTitleEn: raw.name,
        defaultTitleZh: raw.nameZh,
        showStats: true,
        creditToggleable: true,
        showCreditByDefault: false
      }
    }
  };

  return { ok: true, theme };
}

export function getBuiltinThemes(): AtlasTheme[] {
  const list: AtlasTheme[] = [];
  for (const raw of [freeMoonlitInkRaw, freeXuanPaperRaw]) {
    const check = validateTheme(raw);
    if (check.ok) {
      list.push({ ...check.theme, source: "built-in" });
    }
  }
  return list;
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
    if (file && "extension" in file) {
      const tfile = file as TFile;
      const buf = await app.vault.readBinary(tfile);
      return bytesToDataUrl(buf, tfile.extension);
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
