import type {
  ArmillaryPlane,
  AtlasTheme,
  ColophonCalendar,
  NodeStyle,
  ParticleKind,
  PosterFrameStyle,
  PosterMounting,
  ThemeSource,
  ThemeV2Atmosphere
} from "./types";
import freeXuanPaperRaw from "./builtin-themes/free-xuan-paper.json";
import freeMoonlitInkRaw from "./builtin-themes/free-moonlit-ink.json";

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
const FALLBACK_SEAL = "#4F6570";

const SUGGESTED_MOUNTING: Record<string, PosterMounting> = {
  "free-xuan-paper": "handscroll-geshui",
  "free-moonlit-ink": "stele-rubbing",
  "pro-qinglv-shanhe": "handscroll-geshui",
  "pro-bamboo-mist": "handscroll-geshui",
  "pro-jade-cloud": "handscroll-geshui",
  "pro-song-celadon": "celadon-crackle",
  "pro-winter-river": "celadon-crackle",
  "pro-stone-stele": "stele-rubbing",
  "pro-suzhou-celestial": "stele-rubbing",
  "pro-indigo-scroll": "stele-rubbing",
  "pro-tidemark-silver": "stele-rubbing",
  "pro-autumn-mist": "stele-rubbing"
};

const SUGGESTED_PARTICLES: Record<string, ParticleKind> = {
  "pro-winter-river": "snow",
  "pro-bamboo-mist": "mist",
  "pro-tidemark-silver": "tide-spark",
  "free-xuan-paper": "mist"
};

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isHex(v: unknown): v is string {
  return typeof v === "string" && HEX_RE.test(v);
}

function isNum(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
}

function isHexPalette(v: unknown): v is string[] {
  return Array.isArray(v) && v.length > 0 && v.every(isHex);
}

function isSafeRelTexture(v: unknown): v is string | null {
  if (v === null || v === undefined || v === "") return true;
  if (typeof v !== "string") return false;
  if (v.includes("..") || v.startsWith("/") || v.includes("\\") || /^https?:/i.test(v)) return false;
  return /\.(png|webp)$/i.test(v);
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

export function isNearVermilion(hex: string): boolean {
  if (!isHex(hex)) return true;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0 || d / max <= 0.35) return false;
  let hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue *= 60;
  if (hue < 0) hue += 360;
  return Math.min(hue, 360 - hue) <= 22;
}

export function sanitizeSealColor(hex: unknown, fallback = FALLBACK_SEAL): string {
  if (!isHex(hex) || isNearVermilion(hex)) return fallback;
  return hex;
}

function asBool(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}
function asNum(v: unknown, min: number, max: number, fallback: number): number {
  return isNum(v, min, max) ? v : fallback;
}
function asPlane(v: unknown, fallback: ArmillaryPlane): ArmillaryPlane {
  return v === "floor" || v === "dome" ? v : fallback;
}
function asParticleKind(v: unknown, fallback: ParticleKind): ParticleKind {
  return v === "dust" || v === "snow" || v === "mist" || v === "tide-spark" || v === "none" ? v : fallback;
}
function asMounting(v: unknown): PosterMounting | null {
  return v === "v1" || v === "handscroll-geshui" || v === "celadon-crackle" || v === "stele-rubbing" ? v : null;
}
function asCalendar(v: unknown, fallback: ColophonCalendar): ColophonCalendar {
  return v === "gregorian" || v === "ganzhi" || v === "both" ? v : fallback;
}

function defaultV2Atmosphere(id: string, mode: "light" | "dark", source: ThemeSource): ThemeV2Atmosphere {
  const on = source === "built-in";
  const dark = on && mode === "dark";
  const light = on && mode === "light";
  return {
    enabled: on,
    armillary: { enabled: dark, mansionLabels: dark, directionLabels: dark, plane: "floor" },
    silverMoon: dark,
    cloudMist: { enabled: dark, opacity: 0.5 },
    mountains: { enabled: light, layers: 4, parallax: 1, mistBands: true },
    nodesTiered: on,
    links: { curved: on, bend: 0.1, segments: 8 },
    ripple: { enabled: on, span: 0.05 },
    particles: { kind: on ? (SUGGESTED_PARTICLES[id] ?? (light ? "mist" : "dust")) : "dust", density: light ? 0.28 : 0.5 }
  };
}

function parseV2Atmosphere(
  rawAtm: Record<string, unknown>,
  id: string,
  mode: "light" | "dark",
  source: ThemeSource
): ThemeV2Atmosphere {
  const d = defaultV2Atmosphere(id, mode, source);
  const b = isObj(rawAtm.v2) ? rawAtm.v2 : null;
  if (!b) return d;
  const arm = isObj(b.armillary) ? b.armillary : {};
  const mist = isObj(b.cloudMist) ? b.cloudMist : {};
  const mt = isObj(b.mountains) ? b.mountains : {};
  const nodes = isObj(b.nodes) ? b.nodes : {};
  const links = isObj(b.links) ? b.links : {};
  const ripple = isObj(b.ripple) ? b.ripple : {};
  const particles = isObj(b.particles) ? b.particles : {};
  return {
    enabled: asBool(b.enabled, d.enabled),
    armillary: {
      enabled: asBool(arm.enabled, d.armillary.enabled),
      mansionLabels: asBool(arm.mansionLabels, d.armillary.mansionLabels),
      directionLabels: asBool(arm.directionLabels, d.armillary.directionLabels),
      plane: asPlane(arm.plane, d.armillary.plane)
    },
    silverMoon: asBool(b.silverMoon, d.silverMoon) && mode === "dark",
    cloudMist: { enabled: asBool(mist.enabled, d.cloudMist.enabled), opacity: asNum(mist.opacity, 0, 1, d.cloudMist.opacity) },
    mountains: {
      enabled: asBool(mt.enabled, d.mountains.enabled) && mode === "light",
      layers: Math.round(asNum(mt.layers, 1, 4, d.mountains.layers)),
      parallax: asNum(mt.parallax, 0, 2, d.mountains.parallax),
      mistBands: asBool(mt.mistBands, d.mountains.mistBands)
    },
    nodesTiered: asBool(nodes.tiered, d.nodesTiered),
    links: {
      curved: asBool(links.curved, d.links.curved),
      bend: asNum(links.bend, 0, 0.4, d.links.bend),
      segments: links.segments === 4 || links.segments === 8 ? links.segments : d.links.segments
    },
    ripple: { enabled: asBool(ripple.enabled, d.ripple.enabled), span: asNum(ripple.span, 0.01, 0.2, d.ripple.span) },
    particles: { kind: asParticleKind(particles.kind, d.particles.kind), density: asNum(particles.density, 0, 1, d.particles.density) }
  };
}

export function isAtmosphereV2Active(theme: AtlasTheme, globalEnabled: boolean): boolean {
  return Boolean(globalEnabled && theme.v2?.enabled);
}

export function resolvePosterMounting(
  theme: AtlasTheme,
  choice: PosterMounting | "theme-default" | undefined,
  applyV2Mounting: boolean
): PosterMounting {
  if (choice && choice !== "theme-default") return choice;
  if (!applyV2Mounting) return "v1";
  const mounting = theme.poster.mounting ?? "v1";
  if (theme.source === "vault" && !theme.v2?.enabled) return "v1";
  return mounting;
}

export function validateTheme(
  raw: unknown,
  opts?: { source?: ThemeSource }
): { ok: true; theme: AtlasTheme } | { ok: false; error: string } {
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
  const palHex = [
    pal.bgTop, pal.bgBottom, pal.fogColor, pal.nodePrimary, pal.nodeSecondary, pal.nodeHub, pal.nodeHighlight,
    pal.edgeColor, pal.edgeHighlight, pal.dustColor, pal.orbitRingColor, pal.labelColor, pal.hudText, pal.hudAccent
  ];
  if (!palHex.every(isHex)) return { ok: false, error: "Invalid hex color in palette." };
  const bgTop = palHex[0];
  const bgBottom = palHex[1];
  const fogColor = palHex[2];
  const nodePrimary = palHex[3];
  const nodeSecondary = palHex[4];
  const nodeHub = palHex[5];
  const nodeHighlight = palHex[6];
  const edgeColor = palHex[7];
  const edgeHighlight = palHex[8];
  const dustColor = palHex[9];
  const orbitRingColor = palHex[10];
  const labelColor = palHex[11];
  const hudAccent = palHex[13];
  if (!isHexPalette(pal.clusterPalette)) return { ok: false, error: "Invalid palette.clusterPalette." };
  if (!isNum(pal.fogDensity, 0, 0.05) || !isNum(pal.edgeOpacity, 0, 1) || !isNum(pal.dustOpacity, 0, 1)) {
    return { ok: false, error: "Invalid numeric density/opacity in palette." };
  }

  if (!isObj(atm)) return { ok: false, error: "Missing atmosphere block." };
  if (!isNum(atm.nodeScale, 0.4, 2.5) || !isNum(atm.dustDensity, 0, 1)) {
    return { ok: false, error: "Invalid atmosphere numeric parameters." };
  }

  if (!isObj(pos)) return { ok: false, error: "Missing poster block." };
  const posHex = [pos.matColor, pos.borderColor, pos.innerRuleColor, pos.titleColor, pos.subtitleColor];
  if (!posHex.every(isHex)) return { ok: false, error: "Invalid hex color in poster block." };
  const matColor = posHex[0];
  const borderColor = posHex[1];
  const titleColor = posHex[3];
  const subtitleColor = posHex[4];
  if (!isSafeRelTexture(pos.overlayFile)) {
    return { ok: false, error: "Unsafe poster.overlayFile path." };
  }

  const source: ThemeSource = opts?.source ?? "vault";
  const overlayFile = typeof pos.overlayFile === "string" && pos.overlayFile.trim() ? pos.overlayFile.trim() : null;
  const ringOpacity = typeof pal.orbitRingOpacity === "number" ? pal.orbitRingOpacity : 0.18;
  const showRings = Boolean(atm.showCelestialRings) && ringOpacity > 0;
  const dustCount = Math.round(Number(atm.dustDensity) * 420);
  const inkHalo = typeof atm.inkHalo === "number" ? atm.inkHalo : 0.5;
  const labelBg = typeof pal.labelBg === "string" ? pal.labelBg : "rgba(20, 28, 36, 0.82)";
  const hudBorder = typeof pal.hudBorder === "string" ? pal.hudBorder : "rgba(183, 201, 217, 0.24)";
  const v2 = parseV2Atmosphere(atm, raw.id, raw.mode, source);
  const posterV2 = isObj(pos.v2) ? pos.v2 : null;
  const suggestedMount = SUGGESTED_MOUNTING[raw.id] ?? (raw.mode === "dark" ? "stele-rubbing" : "handscroll-geshui");
  const parsedMount = posterV2 ? asMounting(posterV2.mounting) : null;
  const mounting: PosterMounting =
    parsedMount ?? (source === "built-in" || v2.enabled ? suggestedMount : "v1");
  const calendar = asCalendar(posterV2?.colophonCalendar, mounting === "v1" ? "gregorian" : "both");
  const sealFallback = mounting === "celadon-crackle" ? "#4F7472" : mounting === "stele-rubbing" ? "#A89878" : "#3C6E66";
  const sealTextRaw = typeof pos.sealText === "string" ? pos.sealText.trim() : "";
  const sealText = sealTextRaw ? sealTextRaw.slice(0, 4) : mounting === "celadon-crackle" ? "天青" : mounting === "stele-rubbing" ? "观星" : "清辉";

  const theme: AtlasTheme = {
    schemaVersion: 1,
    id: raw.id,
    tier: raw.id.startsWith("pro-") ? "pro" : "free",
    name: { en: raw.name, zh: raw.nameZh },
    subtitle: { en: raw.description, zh: raw.descriptionZh },
    mode: raw.mode,
    scene: {
      backgroundTop: bgTop,
      backgroundBottom: bgBottom,
      fogColor,
      fogDensity: pal.fogDensity,
      bgTexture: overlayFile,
      bgTextureOpacity: overlayFile ? 0.18 : 0,
      ambientGlowColor: nodeHighlight,
      ambientGlowOpacity: 0.16
    },
    celestial: {
      enabled: showRings || raw.mode === "dark",
      ringCount: showRings ? 4 : 0,
      ringColor: orbitRingColor,
      ringOpacity,
      meridianCount: showRings ? 12 : 0,
      meridianOpacity: ringOpacity * 0.45,
      moonEmblem: {
        enabled: showRings,
        style: raw.mode === "dark" ? "crescent" : "seal-ring",
        color: nodeHub,
        opacity: raw.mode === "dark" ? 0.82 : 0.42
      },
      dustParticles: {
        enabled: dustCount > 0 && pal.dustOpacity > 0,
        count: dustCount,
        color: dustColor,
        opacity: pal.dustOpacity,
        size: 1.5
      }
    },
    nodes: {
      baseColor: nodePrimary,
      hubColor: nodeHub,
      orphanColor: nodeSecondary,
      clusterPalette: pal.clusterPalette,
      haloColor: nodeHighlight,
      haloOpacity: Math.min(0.6, inkHalo * 0.52),
      baseSize: 3.2 * atm.nodeScale,
      hubScaleMax: 2.35,
      style: mapAtmosphereToNodeStyle(atm.style)
    },
    links: {
      color: edgeColor,
      highlightColor: edgeHighlight,
      opacity: pal.edgeOpacity,
      highlightOpacity: 0.86
    },
    labels: {
      textColor: labelColor,
      mutedColor: subtitleColor,
      pillBg: labelBg,
      pillBorder: hudBorder,
      fontFamily: "serif"
    },
    timeline: {
      revealGlowColor: nodeHighlight,
      trailFadeMs: 700
    },
    poster: {
      paperColor: matColor,
      paperTexture: overlayFile,
      paperTextureOpacity: overlayFile ? 0.28 : 0,
      frameStyle: mapPosterFrameStyle(pos.frameStyle),
      borderColor,
      accentColor: hudAccent,
      titleColor,
      metaColor: subtitleColor,
      supportedRatios: ["16:9", "3:4", "1:1"],
      colophon: {
        defaultTitleEn: raw.name,
        defaultTitleZh: raw.nameZh,
        showStats: true,
        creditToggleable: true,
        showCreditByDefault: false
      },
      mounting,
      colophonCalendar: calendar,
      sealText,
      sealColor: sanitizeSealColor(pos.sealColor, sealFallback)
    },
    v2,
    source
  };

  return { ok: true, theme };
}

export function getBuiltinThemes(): AtlasTheme[] {
  const list: AtlasTheme[] = [];
  for (const raw of [freeMoonlitInkRaw, freeXuanPaperRaw]) {
    const check = validateTheme(raw, { source: "built-in" });
    if (check.ok) {
      list.push({ ...check.theme, source: "built-in" });
    }
  }
  return list;
}
