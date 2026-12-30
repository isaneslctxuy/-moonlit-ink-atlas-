import type { AtlasTheme, GraphData, PosterExportOptions, PosterRatio } from "./types";
import type { AtlasWebGLScene } from "./webgl-scene";

export const POSTER_DIMENSIONS: Record<PosterRatio, { width: number; height: number }> = {
  "16:9": { width: 3840, height: 2160 },
  "3:4": { width: 2400, height: 3200 },
  "1:1": { width: 2880, height: 2880 }
};

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawFrameDecoration(
  ctx: CanvasRenderingContext2D,
  theme: AtlasTheme,
  w: number,
  h: number,
  pad: number
): void {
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
    // Classic Oriental horizontal/vertical scroll margin with subtle corner brackets
    ctx.lineWidth = Math.max(2, w * 0.0011);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    const tick = Math.round(pad * 0.55);
    ctx.strokeStyle = poster.accentColor;
    ctx.lineWidth = Math.max(3, w * 0.0014);
    const corners: Array<[number, number, number, number]> = [
      [pad, pad, 1, 1],
      [w - pad, pad, -1, 1],
      [pad, h - pad, 1, -1],
      [w - pad, h - pad, -1, -1]
    ];
    for (const [cx, cy, dx, dy] of corners) {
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
    // minimal-plate
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = Math.max(1.5, w * 0.0007);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
  }

  ctx.restore();
}

export async function renderPosterCanvas(
  webglScene: AtlasWebGLScene,
  data: GraphData,
  theme: AtlasTheme,
  opts: PosterExportOptions
): Promise<HTMLCanvasElement> {
  const { width, height } = POSTER_DIMENSIONS[opts.ratio];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas context unavailable.");

  // 1. Paper / Sky backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, theme.scene.backgroundTop);
  grad.addColorStop(1, theme.scene.backgroundBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Optional local Vault paper texture
  if (theme.resolvedPaperTextureUrl && theme.poster.paperTextureOpacity > 0) {
    const texImg = await loadImage(theme.resolvedPaperTextureUrl);
    if (texImg) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, theme.poster.paperTextureOpacity);
      ctx.drawImage(texImg, 0, 0, width, height);
      ctx.restore();
    }
  }

  // 2. Render 4K WebGL graph frame inside inner mat
  const pad = Math.round(Math.min(width, height) * 0.048);
  const footerH = Math.round(Math.min(width, height) * 0.11);
  const innerX = pad + 28;
  const innerY = pad + 28;
  const innerW = width - innerX * 2;
  const innerH = height - innerY - pad - footerH;

  const glFrame = webglScene.renderOffscreenFrame(innerW, innerH);
  ctx.drawImage(glFrame, innerX, innerY, innerW, innerH);

  // 3. Frame border & ornaments
  drawFrameDecoration(ctx, theme, width, height, pad);

  // 4. Colophon typography (Title + optional Vault stats + strictly optional credit toggle)
  const fontStack =
    theme.labels.fontFamily === "serif"
      ? "Georgia, 'Songti SC', 'Noto Serif CJK SC', serif"
      : "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

  const baseY = height - pad - Math.round(footerH * 0.42);
  const leftX = pad + 44;
  const rightX = width - pad - 44;

  const titleSize = Math.round(Math.min(width, height) * 0.028);
  const metaSize = Math.round(Math.min(width, height) * 0.0145);

  ctx.save();
  ctx.fillStyle = theme.poster.titleColor;
  ctx.font = `600 ${titleSize}px ${fontStack}`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillText(opts.title, leftX, baseY);

  if (opts.showStats) {
    const dateStr = new Date().toISOString().slice(0, 10);
    const statsText =
      opts.lang === "zh"
        ? `${data.nodes.length} 篇笔记 · ${data.links.length} 条连线 · ${theme.name.zh} · ${dateStr}`
        : `${data.nodes.length} notes · ${data.links.length} links · ${theme.name.en} · ${dateStr}`;
    ctx.fillStyle = theme.poster.metaColor;
    ctx.font = `400 ${metaSize}px ${fontStack}`;
    ctx.fillText(statsText, leftX, baseY + Math.round(metaSize * 1.65));
  }

  // Strictly optional corner attribution (defaults OFF; never forced)
  if (opts.includeCredit) {
    ctx.fillStyle = theme.poster.metaColor;
    ctx.globalAlpha = 0.72;
    ctx.font = `400 ${Math.round(metaSize * 0.92)}px ${fontStack}`;
    ctx.textAlign = "right";
    ctx.fillText("Moonlit Ink Atlas", rightX, baseY + Math.round(metaSize * 1.5));
  }
  ctx.restore();

  return canvas;
}

export async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Failed to encode PNG poster."));
        return;
      }
      blob.arrayBuffer().then(resolve, reject);
    }, "image/png");
  });
}
