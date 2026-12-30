import { Modal, Notice, Setting, normalizePath } from "obsidian";
import type { App } from "obsidian";
import type {
  AtlasSettings,
  AtlasTheme,
  GraphData,
  PosterExportOptions,
  PosterMountingChoice,
  PosterRatio
} from "./types";
import type { AtlasWebGLScene } from "./webgl-scene";
import { canvasToPngBytes, renderPosterCanvas } from "./poster-exporter";
import { getStrings } from "./i18n";

export class PosterExportModal extends Modal {
  private webglScene: AtlasWebGLScene;
  private data: GraphData;
  private theme: AtlasTheme;
  private settings: AtlasSettings;
  private lang: "en" | "zh";
  private onSaveCreditPref: (val: boolean) => Promise<void>;

  constructor(
    app: App,
    webglScene: AtlasWebGLScene,
    data: GraphData,
    theme: AtlasTheme,
    settings: AtlasSettings,
    lang: "en" | "zh",
    onSaveCreditPref: (val: boolean) => Promise<void>
  ) {
    super(app);
    this.webglScene = webglScene;
    this.data = data;
    this.theme = theme;
    this.settings = settings;
    this.lang = lang;
    this.onSaveCreditPref = onSaveCreditPref;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    const s = getStrings(this.lang);
    this.titleEl.setText(s.posterModalTitle);

    const opts: PosterExportOptions = {
      ratio: this.theme.poster.supportedRatios[0] ?? "16:9",
      title:
        this.lang === "zh"
          ? this.theme.poster.colophon.defaultTitleZh
          : this.theme.poster.colophon.defaultTitleEn,
      subtitle: "",
      showStats: this.theme.poster.colophon.showStats,
      includeCredit: this.settings.includePosterCredit && this.theme.poster.colophon.creditToggleable,
      outputFolder: this.settings.posterOutputFolder,
      lang: this.lang,
      mounting: "theme-default",
      applyV2Mounting: this.settings.applyV2Mounting
    };

    new Setting(contentEl).setName(s.posterRatio).addDropdown((dd) => {
      for (const r of this.theme.poster.supportedRatios) {
        dd.addOption(r, r);
      }
      dd.setValue(opts.ratio);
      dd.onChange((val) => {
        opts.ratio = val as PosterRatio;
      });
    });

    new Setting(contentEl).setName(s.posterMountingLabel).addDropdown((dd) => {
      dd.addOption("theme-default", s.posterMountingTheme);
      dd.addOption("handscroll-geshui", s.posterMountingHandscroll);
      dd.addOption("celadon-crackle", s.posterMountingCeladon);
      dd.addOption("stele-rubbing", s.posterMountingStele);
      dd.addOption("v1", s.posterMountingClassic);
      dd.setValue(opts.mounting ?? "theme-default");
      dd.onChange((val) => {
        opts.mounting = val as PosterMountingChoice;
      });
    });

    new Setting(contentEl).setName(s.posterTitleLabel).addText((t) => {
      t.setValue(opts.title);
      t.onChange((val) => {
        opts.title = val.trim() || opts.title;
      });
    });

    new Setting(contentEl).setName(s.posterStatsLabel).addToggle((tg) => {
      tg.setValue(opts.showStats);
      tg.onChange((val) => {
        opts.showStats = val;
      });
    });

    new Setting(contentEl)
      .setName(s.posterCreditLabel)
      .setDesc(s.posterCreditDesc)
      .addToggle((tg) => {
        tg.setValue(opts.includeCredit);
        tg.onChange((val) => {
          opts.includeCredit = val;
          void this.onSaveCreditPref(val);
        });
      });

    new Setting(contentEl).setName(s.posterFolderLabel).addText((t) => {
      t.setValue(opts.outputFolder);
      t.onChange((val) => {
        opts.outputFolder = val.trim() || "Atlas Posters";
      });
    });

    new Setting(contentEl).addButton((btn) => {
      btn
        .setButtonText(s.posterExportBtn)
        .setCta()
        .onClick(() => {
          void this.runExport(opts, btn);
        });
    });
  }

  private async runExport(
    opts: PosterExportOptions,
    btn: { setDisabled: (d: boolean) => unknown; setButtonText: (t: string) => unknown }
  ): Promise<void> {
    const s = getStrings(this.lang);
    btn.setDisabled(true);
    btn.setButtonText(s.posterExporting);
    try {
      const canvas = await renderPosterCanvas(this.webglScene, this.data, this.theme, opts);
      const pngBytes = await canvasToPngBytes(canvas);

      const folder = normalizePath(opts.outputFolder || "Atlas Posters");
      if (!this.app.vault.getAbstractFileByPath(folder)) {
        await this.app.vault.createFolder(folder);
      }

      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const filePath = normalizePath(`${folder}/atlas-${this.theme.id}-${opts.ratio.replace(":", "x")}-${stamp}.png`);
      await this.app.vault.createBinary(filePath, pngBytes);
      new Notice(`${s.posterSaved} ${filePath}`);
      this.close();
    } catch (err) {
      new Notice(`Poster export failed: ${String(err)}`);
      btn.setDisabled(false);
      btn.setButtonText(s.posterExportBtn);
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
