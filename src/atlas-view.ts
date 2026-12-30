import { ItemView, Notice, WorkspaceLeaf } from "obsidian";
import type MoonlitInkAtlasPlugin from "./main";
import type { AtlasTheme, GraphData, GraphNode } from "./types";
import { getStrings, resolveLang } from "./i18n";
import { readNoteExcerpt, scanVaultGraph } from "./vault-scanner";
import { AtlasWebGLScene } from "./webgl-scene";
import { PosterExportModal } from "./poster-modal";
import { importThemePackToVault } from "./zip-importer";

export const VIEW_TYPE_MOONLIT_ATLAS = "moonlit-ink-atlas-view";

export class MoonlitAtlasView extends ItemView {
  private plugin: MoonlitInkAtlasPlugin;
  private webglScene: AtlasWebGLScene | null = null;
  private data: GraphData | null = null;
  private themes: AtlasTheme[] = [];
  private activeTheme: AtlasTheme | null = null;

  private timelineOpen = false;
  private timelinePlaying = false;
  private timelineValue = 1.0;
  private timelineRaf = 0;
  private timelineLastTs = 0;

  private stageEl: HTMLElement | null = null;
  private drawerEl: HTMLElement | null = null;
  private timelineBarEl: HTMLElement | null = null;
  private timelineSliderEl: HTMLInputElement | null = null;
  private timelineLabelEl: HTMLElement | null = null;
  private timelinePlayBtn: HTMLButtonElement | null = null;
  private themeSelectEl: HTMLSelectElement | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: MoonlitInkAtlasPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return VIEW_TYPE_MOONLIT_ATLAS;
  }

  getDisplayText(): string {
    const s = getStrings(resolveLang(this.plugin.settings.language));
    return s.viewTitle;
  }

  getIcon(): string {
    return "compass";
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass("mia-root");

    const lang = resolveLang(this.plugin.settings.language);
    const s = getStrings(lang);

    this.themes = await this.plugin.getThemes();
    this.activeTheme =
      this.themes.find((t) => t.id === this.plugin.settings.activeThemeId) ?? this.themes[0];
    this.data = scanVaultGraph(this.app, this.plugin.settings.excludedFolders);

    if (this.data.nodes.length === 0) {
      const empty = this.contentEl.createDiv({ cls: "mia-empty" });
      empty.setText(s.noNotesFound);
      return;
    }

    this.stageEl = this.contentEl.createDiv({ cls: "mia-stage" });
    this.applyThemeVars(this.activeTheme);

    try {
      this.webglScene = new AtlasWebGLScene(
        this.stageEl,
        this.data,
        this.activeTheme,
        {
          lowPowerMode: this.plugin.settings.lowPowerMode,
          showHubLabels: this.plugin.settings.showHubLabels,
          maxHubLabels: this.plugin.settings.maxHubLabels,
          showLinks: this.plugin.settings.showLinksByDefault,
          guofengV2Atmosphere: this.plugin.settings.guofengV2Atmosphere
        },
        {
          onSelectNode: (node) => {
            void this.renderDrawer(node);
          }
        }
      );
    } catch {
      this.renderFallbackList(this.stageEl, this.data);
      return;
    }

    this.buildHud(lang);
    this.drawerEl = this.contentEl.createDiv({ cls: "mia-drawer is-hidden" });
    this.buildTimelineBar(lang);
  }

  private applyThemeVars(theme: AtlasTheme): void {
    const root = this.contentEl;
    root.toggleClass("is-light", theme.mode === "light");
    root.toggleClass("is-dark", theme.mode === "dark");
    root.setCssProps({
      "--mia-text": theme.labels.textColor,
      "--mia-muted": theme.labels.mutedColor,
      "--mia-surface": theme.labels.pillBg,
      "--mia-border": theme.labels.pillBorder,
      "--mia-accent": theme.poster.accentColor,
      "--mia-bg-top": theme.scene.backgroundTop,
      "--mia-bg-bottom": theme.scene.backgroundBottom,
      "--mia-slider-accent": theme.mode === "light" ? "#3D6A73" : "#9BC4CB"
    });
    if (this.stageEl) {
      this.stageEl.setCssProps({
        "--mia-bg-top": theme.scene.backgroundTop,
        "--mia-bg-bottom": theme.scene.backgroundBottom
      });
    }
  }

  private buildHud(lang: "en" | "zh"): void {
    const s = getStrings(lang);
    const hud = this.contentEl.createDiv({ cls: "mia-hud" });

    const left = hud.createDiv({ cls: "mia-hud-group" });
    this.themeSelectEl = left.createEl("select", { cls: "mia-select" });
    this.populateThemeSelect(lang);
    this.themeSelectEl.addEventListener("change", () => {
      const id = this.themeSelectEl?.value;
      const found = this.themes.find((t) => t.id === id);
      if (!found || !this.webglScene) return;
      this.activeTheme = found;
      this.plugin.settings.activeThemeId = found.id;
      void this.plugin.saveSettings();
      this.applyThemeVars(found);
      this.webglScene.setTheme(found);
    });

    const searchInput = left.createEl("input", {
      cls: "mia-search",
      attr: { type: "text", placeholder: s.searchPlaceholder }
    });
    const resultsBox = left.createDiv({ cls: "mia-search-results is-hidden" });
    searchInput.addEventListener("input", () => {
      const q = searchInput.value.trim().toLowerCase();
      resultsBox.empty();
      if (!q || !this.data) {
        resultsBox.addClass("is-hidden");
        return;
      }
      const matches = this.data.nodes
        .filter((n) => n.title.toLowerCase().includes(q) || n.id.toLowerCase().includes(q))
        .slice(0, 8);
      if (matches.length === 0) {
        resultsBox.addClass("is-hidden");
        return;
      }
      resultsBox.removeClass("is-hidden");
      for (const m of matches) {
        const item = resultsBox.createDiv({ cls: "mia-search-item" });
        item.setText(m.title);
        item.addEventListener("click", () => {
          this.webglScene?.focusNodeById(m.id);
          resultsBox.addClass("is-hidden");
          searchInput.value = m.title;
        });
      }
    });

    const resetBtn = left.createEl("button", { cls: "mia-btn", text: s.resetView });
    resetBtn.addEventListener("click", () => this.webglScene?.resetCamera(false));

    const right = hud.createDiv({ cls: "mia-hud-group" });

    const timelineBtn = right.createEl("button", { cls: "mia-btn", text: s.timeline });
    timelineBtn.addEventListener("click", () => {
      this.timelineOpen = !this.timelineOpen;
      this.timelineBarEl?.toggleClass("is-hidden", !this.timelineOpen);
      if (!this.timelineOpen) {
        this.stopTimeline();
        this.timelineValue = 1.0;
        this.webglScene?.setCutoffTime(1.0);
      }
    });

    const posterBtn = right.createEl("button", { cls: "mia-btn is-accent", text: s.exportPoster });
    posterBtn.addEventListener("click", () => this.openPosterModal());

    const importBtn = right.createEl("button", { cls: "mia-btn", text: s.importPack });
    importBtn.addEventListener("click", () => this.triggerZipImport(lang));
  }

  public async refreshThemes(): Promise<void> {
    this.themes = await this.plugin.getThemes();
    this.populateThemeSelect(resolveLang(this.plugin.settings.language));
    if (this.activeTheme && this.webglScene) {
      const next = this.themes.find((t) => t.id === this.activeTheme?.id) ?? this.activeTheme;
      this.activeTheme = next;
      this.webglScene.setGuofengV2Atmosphere(this.plugin.settings.guofengV2Atmosphere);
      this.webglScene.setTheme(next);
    }
  }

  private populateThemeSelect(lang: "en" | "zh"): void {
    if (!this.themeSelectEl) return;
    this.themeSelectEl.empty();
    for (const t of this.themes) {
      const label = lang === "zh" ? `${t.name.zh} (${t.name.en})` : t.name.en;
      const opt = this.themeSelectEl.createEl("option", { value: t.id, text: label });
      if (this.activeTheme && t.id === this.activeTheme.id) opt.selected = true;
    }
  }

  public openPosterModal(): void {
    if (!this.webglScene || !this.data || !this.activeTheme) return;
    const lang = resolveLang(this.plugin.settings.language);
    new PosterExportModal(
      this.app,
      this.webglScene,
      this.data,
      this.activeTheme,
      this.plugin.settings,
      lang,
      async (val) => {
        this.plugin.settings.includePosterCredit = val;
        await this.plugin.saveSettings();
      }
    ).open();
  }

  public triggerZipImport(lang: "en" | "zh"): void {
    const s = getStrings(lang);
    const input = createEl("input", {
      type: "file",
      attr: { accept: ".zip,application/zip" }
    });
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      void (async () => {
        try {
          const buf = await file.arrayBuffer();
          const res = await importThemePackToVault(
            this.app,
            this.plugin.settings.themesFolder,
            new Uint8Array(buf)
          );
          this.themes = await this.plugin.getThemes();
          this.populateThemeSelect(lang);
          new Notice(`${s.importSuccess}: ${res.importedIds.length}`);
        } catch (err) {
          new Notice(`${s.importFailed}: ${String(err)}`);
        }
      })();
    });
    input.click();
  }

  private buildTimelineBar(lang: "en" | "zh"): void {
    const s = getStrings(lang);
    this.timelineBarEl = this.contentEl.createDiv({ cls: "mia-timeline is-hidden" });

    this.timelinePlayBtn = this.timelineBarEl.createEl("button", { cls: "mia-btn", text: s.play });
    this.timelinePlayBtn.addEventListener("click", () => {
      if (this.timelinePlaying) {
        this.stopTimeline();
      } else {
        if (this.timelineValue >= 0.999) this.timelineValue = 0.0;
        this.startTimeline(lang);
      }
    });

    this.timelineSliderEl = this.timelineBarEl.createEl("input", {
      cls: "mia-slider",
      attr: { type: "range", min: "0", max: "1000", value: "1000" }
    });
    this.timelineSliderEl.addEventListener("input", () => {
      this.stopTimeline();
      this.timelineValue = Number(this.timelineSliderEl?.value ?? 1000) / 1000;
      this.webglScene?.setCutoffTime(this.timelineValue);
      this.updateTimelineLabel(lang);
    });

    this.timelineLabelEl = this.timelineBarEl.createDiv({ cls: "mia-timeline-label" });
    this.updateTimelineLabel(lang);
  }

  private startTimeline(lang: "en" | "zh"): void {
    const s = getStrings(lang);
    this.timelinePlaying = true;
    if (this.timelinePlayBtn) this.timelinePlayBtn.setText(s.pause);
    this.timelineLastTs = performance.now();

    const step = (now: number): void => {
      if (!this.timelinePlaying) return;
      const dt = (now - this.timelineLastTs) / 1000;
      this.timelineLastTs = now;
      this.timelineValue = Math.min(1, this.timelineValue + dt * 0.09);
      if (this.timelineSliderEl) {
        this.timelineSliderEl.value = String(Math.round(this.timelineValue * 1000));
      }
      this.webglScene?.setCutoffTime(this.timelineValue);
      this.updateTimelineLabel(lang);
      if (this.timelineValue >= 1) {
        this.stopTimeline();
      } else {
        this.timelineRaf = window.requestAnimationFrame(step);
      }
    };
    this.timelineRaf = window.requestAnimationFrame(step);
  }

  private stopTimeline(): void {
    const s = getStrings(resolveLang(this.plugin.settings.language));
    this.timelinePlaying = false;
    window.cancelAnimationFrame(this.timelineRaf);
    if (this.timelinePlayBtn) this.timelinePlayBtn.setText(s.play);
  }

  private updateTimelineLabel(lang: "en" | "zh"): void {
    if (!this.timelineLabelEl || !this.data) return;
    const s = getStrings(lang);
    if (this.timelineValue >= 0.999) {
      this.timelineLabelEl.setText(`${s.timelineAll} (${this.data.nodes.length} ${s.notesUnit})`);
      return;
    }
    const ts = this.data.minTimestamp + (this.data.maxTimestamp - this.data.minTimestamp) * this.timelineValue;
    const dateStr = new Date(ts).toISOString().slice(0, 10);
    const vis = this.data.nodes.filter((n) => n.normTime <= this.timelineValue + 0.0001).length;
    this.timelineLabelEl.setText(`${dateStr} · ${vis}/${this.data.nodes.length} ${s.notesUnit}`);
  }

  private async renderDrawer(node: GraphNode | null): Promise<void> {
    if (!this.drawerEl || !this.data) return;
    this.drawerEl.empty();
    if (!node) {
      this.drawerEl.addClass("is-hidden");
      return;
    }
    const lang = resolveLang(this.plugin.settings.language);
    const s = getStrings(lang);
    this.drawerEl.removeClass("is-hidden");

    const head = this.drawerEl.createDiv({ cls: "mia-drawer-head" });
    head.createEl("div", { cls: "mia-drawer-title", text: node.title });
    const closeBtn = head.createEl("button", { cls: "mia-btn", text: "×" });
    closeBtn.addEventListener("click", () => this.drawerEl?.addClass("is-hidden"));

    const meta = this.drawerEl.createDiv({ cls: "mia-drawer-meta" });
    const dateStr = new Date(node.timestamp).toISOString().slice(0, 10);
    meta.setText(`${s.folderLabel}: ${node.folder} · ${s.dateLabel}: ${dateStr}`);

    const excerptEl = this.drawerEl.createDiv({ cls: "mia-drawer-excerpt" });
    const excerpt = await readNoteExcerpt(this.app, node.id);
    excerptEl.setText(excerpt || node.id);

    const openBtn = this.drawerEl.createEl("button", { cls: "mia-btn is-accent", text: s.openNote });
    openBtn.addEventListener("click", () => {
      void this.app.workspace.openLinkText(node.id, "", false);
    });

    const neighbors = this.data.links
      .filter((l) => l.sourceId === node.id || l.targetId === node.id)
      .map((l) => (l.sourceId === node.id ? this.data!.nodes[l.targetIndex] : this.data!.nodes[l.sourceIndex]))
      .slice(0, 12);

    this.drawerEl.createDiv({ cls: "mia-drawer-sub", text: s.connectedNotes });
    if (neighbors.length === 0) {
      this.drawerEl.createDiv({ cls: "mia-drawer-meta", text: s.noConnections });
    } else {
      const list = this.drawerEl.createDiv({ cls: "mia-neighbor-list" });
      for (const nb of neighbors) {
        const chip = list.createEl("button", { cls: "mia-chip", text: nb.title });
        chip.addEventListener("click", () => this.webglScene?.focusNodeById(nb.id));
      }
    }
  }

  private renderFallbackList(container: HTMLElement, data: GraphData): void {
    const s = getStrings(resolveLang(this.plugin.settings.language));
    const wrap = container.createDiv({ cls: "mia-fallback" });
    wrap.createEl("h3", { text: s.webglFallbackTitle });
    wrap.createEl("p", { text: s.webglFallbackDesc });
    const list = wrap.createEl("ul", { cls: "mia-fallback-list" });
    for (const node of data.nodes.slice(0, 200)) {
      const li = list.createEl("li");
      const btn = li.createEl("button", { cls: "mia-btn", text: `${node.title} (${node.degree})` });
      btn.addEventListener("click", () => {
        void this.app.workspace.openLinkText(node.id, "", false);
      });
    }
  }

  async onClose(): Promise<void> {
    this.stopTimeline();
    this.webglScene?.dispose();
    this.webglScene = null;
    this.contentEl.empty();
  }
}
