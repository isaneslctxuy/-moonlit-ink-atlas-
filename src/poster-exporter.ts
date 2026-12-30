import type { AtlasTheme, ColophonCalendar, GraphData, PosterExportOptions, PosterMounting, PosterRatio } from "./types";
import type { AtlasWebGLScene } from "./webgl-scene";
import { resolvePosterMounting } from "./themes";

export const POSTER_DIMENSIONS: Record<PosterRatio, { width: number; height: number }> = {
  "16:9": { width: 3840, height: 2160 },
  "3:4": { width: 2400, height: 3200 },
  "1:1": { width: 2880, height: 2880 }
};

const STEMS = "甲乙丙丁戊己庚辛壬癸";
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const FONT = "Georgia, 'Songti SC', 'Noto Serif CJK SC', serif";

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

const CORNERS = (pad: number, w: number, h: number): Array<[number, number, number, number]> => [
  [pad, pad, 1, 1],
  [w - pad, pad, -1, 1],
  [pad, h - pad, 1, -1],
  [w - pad, h - pad, -1, -1]
];

function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function ganzhiYear(year: number): string {
  return STEMS[((year - 4) % 10 + 10) % 10] + BRANCHES[((year - 4) % 12 + 12) % 12];
}

function seasonMonth(m: number): string {
  return m >= 10 || m === 0 ? "冬月" : m <= 3 ? "春月" : m <= 6 ? "夏月" : "秋月";
}

function formatColophonDate(date: Date, calendar: ColophonCalendar, lang: "en" | "zh"): string {
  const iso = date.toISOString().slice(0, 10);
  const gz = ganzhiYear(date.getUTCFullYear()) + seasonMonth(date.getUTCMonth());
  if (calendar === "ganzhi") return gz;
  if (calendar === "gregorian") return iso;
  return lang === "zh" ? `${gz} · ${iso}` : `${iso} · ${gz}`;
}

function drawFrameDecoration(ctx: CanvasRenderingContext2D, theme: AtlasTheme, w: number, h: number, pad: number): void {
  const { poster } = theme;
  ctx.save();
  ctx.strokeStyle = poster.borderColor;
  if (poster.frameStyle === "double-hairline") {
    ctx.lineWidth = Math.max(2, w * 0.001);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = Math.max(1, w * 0.0005);
    ctx.strokeRect(pad + 18, pad + 18, w - (pad + 18) * 2, h - (pad + 18) * 2);
  } else if (poster.frameStyle === "scroll-margin") {
    ctx.lineWidth = Math.max(2, w * 0.0011);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    const tick = Math.round(pad * 0.55);
    ctx.strokeStyle = poster.accentColor;
    ctx.lineWidth = Math.max(3, w * 0.0014);
    for (const [cx, cy, dx, dy] of CORNERS(pad, w, h)) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * tick);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * tick, cy);
      ctx.stroke();
    }
  } else if (poster.frameStyle === "stele-border") {
    ctx.lineWidth = Math.max(4, w * 0.0018);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    ctx.lineWidth = Math.max(1.5, w * 0.0007);
    ctx.strokeRect(pad + 26, pad + 26, w - (pad + 26) * 2, h - (pad + 26) * 2);
  } else {
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = Math.max(1.5, w * 0.0007);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
  }
  ctx.restore();
}

function drawSeal(
  ctx: CanvasRenderingContext2D,
  text: string,
  color: string,
  mat: string,
  x: number,
  y: number,
  size: number,
  seed: number
): void {
  const rand = rng(seed);
  const j = size * 0.03;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-size / 2 + rand() * j, -size / 2 + rand() * j);
  ctx.lineTo(size / 2 - rand() * j, -size / 2 + rand() * j);
  ctx.lineTo(size / 2 - rand() * j, size / 2 - rand() * j);
  ctx.lineTo(-size / 2 + rand() * j, size / 2 - rand() * j);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = mat;
  ctx.font = `600 ${Math.round(size * (text.length > 1 ? 0.34 : 0.48))}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (text.length <= 1) ctx.fillText(text, 0, 1);
  else {
    ctx.fillText(text[0] ?? "", 0, -size * 0.16);
    ctx.fillText(text[1] ?? "", 0, size * 0.18);
  }
  ctx.restore();
}

export interface PosterChromeLayout {
  width: number;
  height: number;
  pad: number;
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  footerH: number;
}

export function computePosterLayout(ratio: PosterRatio, mounting: PosterMounting): PosterChromeLayout {
  const { width, height } = POSTER_DIMENSIONS[ratio];
  const minSide = Math.min(width, height);
  const pad = Math.round(minSide * 0.048);
  const footerH = Math.round(minSide * (mounting === "v1" ? 0.11 : mounting === "handscroll-geshui" ? 0.2 : 0.18));
  const innerX = pad + 28;
  const innerY = pad + Math.round(minSide * (mounting === "v1" ? 0 : 0.02)) + 28;
  return {
    width,
    height,
    pad,
    innerX,
    innerY,
    innerW: width - innerX * 2,
    innerH: height - innerY - pad - footerH,
    footerH
  };
}

export function drawPosterBackdrop(
  ctx: CanvasRenderingContext2D,
  theme: AtlasTheme,
  layout: PosterChromeLayout,
  mounting: PosterMounting
): void {
  const { width: w, height: h, pad, innerX, innerY, innerW, innerH } = layout;
  const rand = rng(hashId(theme.id));
  if (mounting === "v1") {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, theme.scene.backgroundTop);
    grad.addColorStop(1, theme.scene.backgroundBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return;
  }
  if (mounting === "handscroll-geshui") {
    ctx.fillStyle = "#E8E0CE";
    ctx.fillRect(0, 0, w, h);
    const band = Math.round(w * 0.055);
    const tile = Math.max(10, (18 * w) / 1600);
    ctx.fillStyle = "#D9CFB8";
    ctx.fillRect(0, 0, band, h);
    ctx.fillRect(w - band, 0, band, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, band, h);
    ctx.rect(w - band, 0, band, h);
    ctx.clip();
    ctx.strokeStyle = ctx.fillStyle = "#A89878";
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = Math.max(1, w / 1600);
    for (const x0 of [0, w - band]) {
      for (let yy = -tile; yy < h + tile; yy += tile) {
        for (let xx = x0 - tile; xx < x0 + band + tile; xx += tile) {
          ctx.beginPath();
          ctx.moveTo(xx + tile * 0.5, yy);
          ctx.lineTo(xx + tile, yy + tile * 0.5);
          ctx.lineTo(xx + tile * 0.5, yy + tile);
          ctx.lineTo(xx, yy + tile * 0.5);
          ctx.closePath();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(xx + tile * 0.5, yy + tile * 0.5, Math.max(1, tile * 0.08), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.045;
    ctx.fillStyle = "#8A8172";
    for (let i = 0, n = Math.round((w * h) / 1400); i < n; i++) ctx.fillRect(rand() * w, rand() * h, 1.2, 1.2);
    ctx.restore();
    ctx.strokeStyle = "#8C7A58";
    ctx.lineWidth = Math.max(1.5, w * 0.0006);
    ctx.strokeRect(innerX - 10, innerY - 10, innerW + 20, innerH + 20);
    ctx.globalAlpha = 0.7;
    ctx.strokeRect(innerX - 18, innerY - 18, innerW + 36, innerH + 36);
    ctx.globalAlpha = 0.45;
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    ctx.globalAlpha = 1;
    return;
  }
  if (mounting === "celadon-crackle") {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#E4ECEA");
    grad.addColorStop(1, "#DCE6E3");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.rect(innerX, innerY, innerW, innerH);
    ctx.clip("evenodd");
    ctx.strokeStyle = "#7E9A96";
    ctx.lineWidth = Math.max(1, w * 0.0006);
    ctx.globalAlpha = 0.48;
    for (let i = 0; i < 18; i++) {
      let x = rand() * w, y = rand() * h, ang = rand() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0, segs = 4 + Math.floor(rand() * 7); s < segs; s++) {
        ang += (rand() - 0.5) * 0.9;
        const step = 18 + rand() * 46;
        x += Math.cos(ang) * step;
        y += Math.sin(ang) * step;
        ctx.lineTo(x, y);
        if (rand() > 0.72) {
          const bang = ang + (rand() > 0.5 ? 1 : -1) * (0.7 + rand() * 0.6);
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(bang) * step * 0.6, y + Math.sin(bang) * step * 0.6);
          ctx.moveTo(x, y);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = "#4F7472";
    ctx.lineWidth = Math.max(1.5, w * 0.0007);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    ctx.globalAlpha = 0.55;
    ctx.strokeRect(innerX - 12, innerY - 12, innerW + 24, innerH + 24);
    ctx.globalAlpha = 1;
    return;
  }
  ctx.fillStyle = "#151718";
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  for (let i = 0, n = Math.round((w * h) / 90); i < n; i++) {
    ctx.globalAlpha = rand() * 0.16;
    ctx.fillStyle = rand() > 0.5 ? "#CBBF9C" : "#5A6066";
    ctx.fillRect(rand() * w, rand() * h, 1.4, 1.4);
  }
  ctx.globalAlpha = 0.08;
  ctx.strokeStyle = "#CBBF9C";
  for (let y = 0; y < h; y += 7) {
    ctx.beginPath();
    ctx.moveTo(0, y + rand() * 2);
    ctx.lineTo(w, y + rand() * 2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = "#CBBF9C";
  ctx.lineWidth = Math.max(2, w * 0.0009);
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
  ctx.globalAlpha = 0.55;
  ctx.strokeRect(innerX - 14, innerY - 14, innerW + 28, innerH + 28);
  ctx.globalAlpha = 1;
  const s = Math.round(Math.min(w, h) * 0.028);
  for (const [cx, cy, dx, dy] of CORNERS(pad, w, h)) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * s * 2.2);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * s * 2.2, cy);
    ctx.moveTo(cx + dx * s * 0.45, cy + dy * s * 1.5);
    ctx.lineTo(cx + dx * s * 0.45, cy + dy * s * 0.45);
    ctx.lineTo(cx + dx * s * 1.5, cy + dy * s * 0.45);
    ctx.moveTo(cx + dx * s * 0.85, cy + dy * s * 1.15);
    ctx.lineTo(cx + dx * s * 0.85, cy + dy * s * 0.85);
    ctx.lineTo(cx + dx * s * 1.15, cy + dy * s * 0.85);
    ctx.stroke();
  }
}

export function drawPosterChrome(
  ctx: CanvasRenderingContext2D,
  theme: AtlasTheme,
  data: GraphData,
  opts: PosterExportOptions,
  layout: PosterChromeLayout,
  mounting: PosterMounting
): void {
  const { width, height, pad, footerH } = layout;
  const font = theme.labels.fontFamily === "serif" ? FONT : "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  if (mounting === "v1") drawFrameDecoration(ctx, theme, width, height, pad);

  const date = new Date();
  const calendar = theme.poster.colophonCalendar ?? (mounting === "v1" ? "gregorian" : "both");
  const dateStr = formatColophonDate(date, calendar, opts.lang);
  const titleSize = Math.round(Math.min(width, height) * 0.028);
  let metaSize = Math.round(Math.min(width, height) * 0.0145);
  const sealSize = Math.round(Math.min(width, height) * 0.055);
  ctx.save();
  ctx.textBaseline = "alphabetic";

  if (mounting === "v1") {
    const baseY = height - pad - Math.round(footerH * 0.42);
    ctx.font = `600 ${titleSize}px ${font}`;
    ctx.textAlign = "left";
    ctx.fillStyle = theme.poster.titleColor;
    ctx.fillText(opts.title, pad + 44, baseY);
    if (opts.showStats) {
      ctx.fillStyle = theme.poster.metaColor;
      ctx.font = `400 ${metaSize}px ${font}`;
      ctx.fillText(
        opts.lang === "zh"
          ? `${data.nodes.length} 篇笔记 · ${data.links.length} 条连线 · ${theme.name.zh} · ${date.toISOString().slice(0, 10)}`
          : `${data.nodes.length} notes · ${data.links.length} links · ${theme.name.en} · ${date.toISOString().slice(0, 10)}`,
        pad + 44,
        baseY + Math.round(metaSize * 1.65)
      );
    }
  } else {
    const hand = mounting === "handscroll-geshui";
    const stele = mounting === "stele-rubbing";
    const x = hand ? pad + 44 : width / 2;
    const baseY = height - pad - Math.round(footerH * (hand ? 0.52 : 0.58));
    ctx.textAlign = hand ? "left" : "center";
    ctx.font = `600 ${titleSize}px ${font}`;
    ctx.fillStyle = stele ? "#E8E2D4" : "#2C3A47";
    ctx.fillText(opts.lang === "zh" ? theme.poster.colophon.defaultTitleZh : opts.title, x, baseY);
    ctx.font = `italic 400 ${Math.round(titleSize * 0.47)}px ${font}`;
    ctx.fillStyle = stele ? "#CBBF9C" : "#5E7278";
    ctx.fillText(theme.poster.colophon.defaultTitleEn, x, baseY + Math.round(titleSize * 0.7));
    if (!hand) {
      const dy = Math.round(titleSize * 1.05);
      ctx.beginPath();
      ctx.moveTo(x, dy - 8);
      ctx.lineTo(x + 7, dy);
      ctx.lineTo(x, dy + 8);
      ctx.lineTo(x - 7, dy);
      ctx.closePath();
      ctx.fill();
    }
    if (opts.showStats) {
      ctx.font = `400 ${metaSize}px ${font}`;
      ctx.fillStyle = stele ? "#CBBF9C" : "#5E7278";
      const zh = `${dateStr} · ${data.nodes.length} 篇笔记 · ${data.links.length} 条连线`;
      const en = `${dateStr} · ${data.nodes.length} notes · ${data.links.length} links`;
      if (hand) {
        ctx.fillText(opts.lang === "zh" ? zh : en, x, baseY + Math.round(titleSize * 1.35));
        ctx.fillText(opts.lang === "zh" ? en : zh, x, baseY + Math.round(titleSize * 1.35 + metaSize * 1.5));
      } else {
        const stats = opts.lang === "zh" ? zh : en;
        const maxW = width - pad * 2 - (opts.includeCredit ? width * 0.16 : 0) - 48;
        while (metaSize > 10 && ctx.measureText(stats).width > maxW) {
          metaSize = Math.max(10, Math.round(metaSize * 0.95));
          ctx.font = `400 ${metaSize}px ${font}`;
        }
        ctx.fillText(stats, x, baseY + Math.round(titleSize * 1.55));
      }
    }
  }

  if (opts.includeCredit) {
    const sealText = (theme.poster.sealText || (mounting === "celadon-crackle" ? "天青" : mounting === "stele-rubbing" ? "观星" : "清辉")).slice(0, 4);
    const mat = mounting === "stele-rubbing" ? "#151718" : mounting === "celadon-crackle" ? "#E4ECEA" : mounting === "handscroll-geshui" ? "#E8E0CE" : theme.poster.paperColor;
    drawSeal(ctx, sealText, theme.poster.sealColor || "#4F6570", mat, width - pad - sealSize * 0.85, height - pad - footerH * 0.48, sealSize, hashId(theme.id) ^ 0xabc);
    ctx.fillStyle = theme.poster.metaColor;
    ctx.globalAlpha = 0.72;
    ctx.font = `400 ${Math.round(metaSize * 0.92)}px ${font}`;
    ctx.textAlign = "right";
    ctx.fillText("Moonlit Ink Atlas", width - pad - 44, height - pad - Math.round(footerH * 0.18));
  }
  ctx.restore();
}

export async function renderPosterCanvas(
  webglScene: AtlasWebGLScene,
  data: GraphData,
  theme: AtlasTheme,
  opts: PosterExportOptions
): Promise<HTMLCanvasElement> {
  const mounting = resolvePosterMounting(theme, opts.mounting, opts.applyV2Mounting !== false);
  const layout = computePosterLayout(opts.ratio, mounting);
  const canvas = createEl("canvas");
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable.");
  drawPosterBackdrop(ctx, theme, layout, mounting);
  if (theme.resolvedPaperTextureUrl && theme.poster.paperTextureOpacity > 0) {
    const texImg = await loadImage(theme.resolvedPaperTextureUrl);
    if (texImg) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, theme.poster.paperTextureOpacity);
      ctx.drawImage(texImg, 0, 0, layout.width, layout.height);
      ctx.restore();
    }
  }
  const glFrame = webglScene.renderOffscreenFrame(layout.innerW, layout.innerH);
  ctx.drawImage(glFrame, layout.innerX, layout.innerY, layout.innerW, layout.innerH);
  drawPosterChrome(ctx, theme, data, opts, layout, mounting);
  return canvas;
}

export async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("PNG encode failed."));
        return;
      }
      blob.arrayBuffer().then(resolve, reject);
    }, "image/png");
  });
}
