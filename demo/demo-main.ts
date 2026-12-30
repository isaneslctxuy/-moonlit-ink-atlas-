import "./obsidian-dom-fallback";
import type {} from "obsidian";
import { getBuiltinThemes } from "../src/themes";
import { AtlasWebGLScene } from "../src/webgl-scene";
import { canvasToPngBytes, renderPosterCanvas } from "../src/poster-exporter";
import { buildDemoVault } from "./demo-data";
import type { AtlasTheme } from "../src/types";

const stage = document.getElementById("stage");
const themeSelect = document.getElementById("theme-select") as HTMLSelectElement | null;
const resetBtn = document.getElementById("reset-btn");
const playBtn = document.getElementById("play-btn");
const slider = document.getElementById("timeline-slider") as HTMLInputElement | null;
const timelineLabel = document.getElementById("timeline-label");
const exportBtn = document.getElementById("export-btn");
const creditCheck = document.getElementById("credit-check") as HTMLInputElement | null;

function applyDemoTheme(theme: AtlasTheme): void {
  const props = {
    "--mia-bg-top": theme.scene.backgroundTop,
    "--mia-bg-bottom": theme.scene.backgroundBottom,
    "--mia-text": theme.labels.textColor,
    "--mia-muted": theme.labels.mutedColor,
    "--mia-surface": theme.labels.pillBg,
    "--mia-border": theme.labels.pillBorder,
    "--mia-accent": theme.poster.accentColor,
    "--mia-slider-accent": theme.mode === "light" ? "#5C564C" : "#9BC4CB"
  };
  document.documentElement.setCssProps(props);
  document.body.setCssProps(props);
  document.body.classList.toggle("is-light", theme.mode === "light");
  document.body.classList.toggle("is-dark", theme.mode === "dark");
  if (stage) stage.setCssProps(props);
}

if (stage) {
  const data = buildDemoVault();
  const themes = getBuiltinThemes();
  let activeTheme = themes[0];
  applyDemoTheme(activeTheme);

  const scene = new AtlasWebGLScene(stage, data, activeTheme, {
    lowPowerMode: false,
    showHubLabels: true,
    maxHubLabels: 16,
    showLinks: true,
    guofengV2Atmosphere: true
  });

  if (themeSelect) {
    for (const t of themes) {
      themeSelect.createEl("option", {
        value: t.id,
        text: `${t.name.en} · ${t.name.zh}`
      });
    }
    themeSelect.addEventListener("change", () => {
      const next = themes.find((t) => t.id === themeSelect.value);
      if (next) {
        activeTheme = next;
        applyDemoTheme(next);
        scene.setTheme(next);
      }
    });
  }

  resetBtn?.addEventListener("click", () => scene.resetCamera(false));

  let playing = false;
  let cutoff = 1.0;
  let raf = 0;
  let lastTs = 0;

  const updateLabel = (): void => {
    if (!timelineLabel) return;
    if (cutoff >= 0.999) {
      timelineLabel.textContent = `Full Demo Vault (${data.nodes.length} notes · ${data.links.length} links)`;
      return;
    }
    const ts = data.minTimestamp + (data.maxTimestamp - data.minTimestamp) * cutoff;
    const vis = data.nodes.filter((n) => n.normTime <= cutoff + 0.0001).length;
    timelineLabel.textContent = `${new Date(ts).toISOString().slice(0, 10)} · ${vis}/${data.nodes.length} notes`;
  };
  updateLabel();

  const stopPlay = (): void => {
    playing = false;
    window.cancelAnimationFrame(raf);
    if (playBtn) playBtn.textContent = "Replay Timeline";
  };

  playBtn?.addEventListener("click", () => {
    if (playing) {
      stopPlay();
      return;
    }
    if (cutoff >= 0.999) cutoff = 0;
    playing = true;
    playBtn.textContent = "Pause";
    lastTs = performance.now();
    const tick = (now: number): void => {
      if (!playing) return;
      cutoff = Math.min(1, cutoff + ((now - lastTs) / 1000) * 0.12);
      lastTs = now;
      if (slider) slider.value = String(Math.round(cutoff * 1000));
      scene.setCutoffTime(cutoff);
      updateLabel();
      if (cutoff >= 1) stopPlay();
      else raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
  });

  slider?.addEventListener("input", () => {
    stopPlay();
    cutoff = Number(slider.value) / 1000;
    scene.setCutoffTime(cutoff);
    updateLabel();
  });

  exportBtn?.addEventListener("click", () => {
    void (async () => {
      exportBtn.textContent = "Rendering 4K...";
      try {
        const canvas = await renderPosterCanvas(scene, data, activeTheme, {
          ratio: "16:9",
          title: activeTheme.poster.colophon.defaultTitleEn,
          subtitle: "",
          showStats: true,
          includeCredit: Boolean(creditCheck?.checked),
          outputFolder: "",
          lang: "en",
          mounting: "theme-default",
          applyV2Mounting: true
        });
        const bytes = await canvasToPngBytes(canvas);
        const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
        const a = createEl("a", {
          href: url,
          attr: { download: `moonlit-ink-atlas-${activeTheme.id}-4k.png` }
        });
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      } finally {
        exportBtn.textContent = "Export 4K Poster";
      }
    })();
  });
}
