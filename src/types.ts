export type ThemeTier = "free" | "pro";
export type ThemeMode = "light" | "dark";
export type MoonEmblemStyle = "crescent" | "full-halo" | "seal-ring" | "none";
export type NodeStyle = "celestial-star" | "ink-drop" | "mineral-gem" | "woodblock-dot";
export type LabelFontFamily = "serif" | "sans";
export type PosterFrameStyle = "double-hairline" | "scroll-margin" | "stele-border" | "minimal-plate";
export type PosterRatio = "16:9" | "3:4" | "1:1";
export type UiLanguage = "auto" | "en" | "zh";
export type ThemeSource = "built-in" | "vault";
export type ArmillaryPlane = "floor" | "dome";
export type ParticleKind = "dust" | "snow" | "mist" | "tide-spark" | "none";
export type PosterMounting = "v1" | "handscroll-geshui" | "celadon-crackle" | "stele-rubbing";
export type PosterMountingChoice = "theme-default" | PosterMounting;
export type ColophonCalendar = "gregorian" | "ganzhi" | "both";

export interface ThemeV2Atmosphere {
  enabled: boolean;
  armillary: { enabled: boolean; mansionLabels: boolean; directionLabels: boolean; plane: ArmillaryPlane };
  silverMoon: boolean;
  cloudMist: { enabled: boolean; opacity: number };
  mountains: { enabled: boolean; layers: number; parallax: number; mistBands: boolean };
  nodesTiered: boolean;
  links: { curved: boolean; bend: number; segments: 4 | 8 };
  ripple: { enabled: boolean; span: number };
  particles: { kind: ParticleKind; density: number };
}

export interface LocalizedText {
  en: string;
  zh: string;
}

export interface AtlasTheme {
  schemaVersion: 1;
  id: string;
  tier: ThemeTier;
  name: LocalizedText;
  subtitle: LocalizedText;
  mode: ThemeMode;
  scene: {
    backgroundTop: string;
    backgroundBottom: string;
    fogColor: string;
    fogDensity: number;
    bgTexture: string | null;
    bgTextureOpacity: number;
    ambientGlowColor: string;
    ambientGlowOpacity: number;
  };
  celestial: {
    enabled: boolean;
    ringCount: number;
    ringColor: string;
    ringOpacity: number;
    meridianCount: number;
    meridianOpacity: number;
    moonEmblem: {
      enabled: boolean;
      style: MoonEmblemStyle;
      color: string;
      opacity: number;
    };
    dustParticles: {
      enabled: boolean;
      count: number;
      color: string;
      opacity: number;
      size: number;
    };
  };
  nodes: {
    baseColor: string;
    hubColor: string;
    orphanColor: string;
    clusterPalette: string[];
    haloColor: string;
    haloOpacity: number;
    baseSize: number;
    hubScaleMax: number;
    style: NodeStyle;
  };
  links: {
    color: string;
    highlightColor: string;
    opacity: number;
    highlightOpacity: number;
  };
  labels: {
    textColor: string;
    mutedColor: string;
    pillBg: string;
    pillBorder: string;
    fontFamily: LabelFontFamily;
  };
  timeline: {
    revealGlowColor: string;
    trailFadeMs: number;
  };
  poster: {
    paperColor: string;
    paperTexture: string | null;
    paperTextureOpacity: number;
    frameStyle: PosterFrameStyle;
    borderColor: string;
    accentColor: string;
    titleColor: string;
    metaColor: string;
    supportedRatios: PosterRatio[];
    colophon: {
      defaultTitleEn: string;
      defaultTitleZh: string;
      showStats: boolean;
      creditToggleable: boolean;
      showCreditByDefault: boolean;
    };
    /** Optional v2 mounting; "v1" keeps the classic frame. */
    mounting?: PosterMounting;
    colophonCalendar?: ColophonCalendar;
    sealText?: string;
    sealColor?: string;
  };
  /** Runtime-resolved data URLs for optional local Vault textures */
  resolvedBgTextureUrl?: string | null;
  resolvedPaperTextureUrl?: string | null;
  source?: ThemeSource;
  /** Normalized optional v2 atmosphere; always filled after validateTheme(). */
  v2?: ThemeV2Atmosphere;
}

export interface GraphNode {
  id: string;
  title: string;
  folder: string;
  tags: string[];
  degree: number;
  timestamp: number;
  /** Normalized [0, 1] timestamp across the vault for GPU timeline reveal */
  normTime: number;
  x: number;
  y: number;
  z: number;
  clusterIndex: number;
  isHub: boolean;
}

export interface GraphLink {
  sourceIndex: number;
  targetIndex: number;
  sourceId: string;
  targetId: string;
  /** Max normalized time of its two endpoints */
  normTime: number;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
  minTimestamp: number;
  maxTimestamp: number;
  folders: string[];
}

export interface AtlasSettings {
  activeThemeId: string;
  language: UiLanguage;
  themesFolder: string;
  posterOutputFolder: string;
  excludedFolders: string[];
  lowPowerMode: boolean;
  showHubLabels: boolean;
  maxHubLabels: number;
  showLinksByDefault: boolean;
  includePosterCredit: boolean;
  guofengV2Atmosphere: boolean;
  applyV2Mounting: boolean;
}

export const DEFAULT_SETTINGS: AtlasSettings = {
  activeThemeId: "free-moonlit-ink",
  language: "auto",
  themesFolder: "moonlit-ink-atlas-themes",
  posterOutputFolder: "Atlas Posters",
  excludedFolders: ["templates", "Templates", ".trash"],
  lowPowerMode: false,
  showHubLabels: true,
  maxHubLabels: 18,
  showLinksByDefault: true,
  includePosterCredit: false,
  guofengV2Atmosphere: true,
  applyV2Mounting: true
};

export interface PosterExportOptions {
  ratio: PosterRatio;
  title: string;
  subtitle: string;
  showStats: boolean;
  includeCredit: boolean;
  outputFolder: string;
  lang: "en" | "zh";
  mounting?: PosterMountingChoice;
  applyV2Mounting?: boolean;
}
