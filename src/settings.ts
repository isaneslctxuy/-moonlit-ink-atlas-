import { Notice, PluginSettingTab, Setting } from "obsidian";
import type { App } from "obsidian";
import type MoonlitInkAtlasPlugin from "./main";
import type { UiLanguage } from "./types";
import { importThemePackToVault } from "./zip-importer";

export class MoonlitAtlasSettingTab extends PluginSettingTab {
  private plugin: MoonlitInkAtlasPlugin;

  constructor(app: App, plugin: MoonlitInkAtlasPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName("Appearance").setHeading();

    new Setting(containerEl)
      .setName("Interface language")
      .setDesc("Choose English, Simplified Chinese, or match Obsidian's locale automatically.")
      .addDropdown((dd) => {
        dd.addOption("auto", "Auto");
        dd.addOption("en", "English");
        dd.addOption("zh", "简体中文");
        dd.setValue(this.plugin.settings.language);
        dd.onChange((val) => {
          this.plugin.settings.language = val as UiLanguage;
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Low-power rendering")
      .setDesc("Reduces pixel ratio, dust particle count, and idle rotation for integrated GPUs.")
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.lowPowerMode);
        tg.onChange((val) => {
          this.plugin.settings.lowPowerMode = val;
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Show hub note labels")
      .setDesc("Display floating titles on the highest-degree hub notes.")
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.showHubLabels);
        tg.onChange((val) => {
          this.plugin.settings.showHubLabels = val;
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Show backlink edges by default")
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.showLinksByDefault);
        tg.onChange((val) => {
          this.plugin.settings.showLinksByDefault = val;
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Excluded folders")
      .setDesc("Comma-separated folder prefixes omitted from the 3D graph.")
      .addText((t) => {
        t.setValue(this.plugin.settings.excludedFolders.join(", "));
        t.onChange((val) => {
          this.plugin.settings.excludedFolders = val
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl).setName("Themes").setHeading();

    new Setting(containerEl)
      .setName("Vault themes folder")
      .setDesc("Local vault folder where imported theme packs are stored.")
      .addText((t) => {
        t.setValue(this.plugin.settings.themesFolder);
        t.onChange((val) => {
          this.plugin.settings.themesFolder = val.trim() || "moonlit-ink-atlas-themes";
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Import theme pack (.zip)")
      .setDesc("Import an offline theme pack ZIP into your vault themes folder.")
      .addButton((btn) => {
        btn.setButtonText("Choose ZIP file").onClick(() => {
          const input = document.createElement("input");
          input.type = "file";
          input.accept = ".zip,application/zip";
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
                await this.plugin.refreshOpenViews();
                new Notice(`Imported ${res.importedIds.length} theme(s) into ${this.plugin.settings.themesFolder}.`);
              } catch (err) {
                new Notice(`Import failed: ${String(err)}`);
              }
            })();
          });
          input.click();
        });
      });

    new Setting(containerEl).setName("Poster export").setHeading();

    new Setting(containerEl)
      .setName("Default poster folder")
      .setDesc("Vault folder where exported 4K PNG posters are saved.")
      .addText((t) => {
        t.setValue(this.plugin.settings.posterOutputFolder);
        t.onChange((val) => {
          this.plugin.settings.posterOutputFolder = val.trim() || "Atlas Posters";
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Include corner attribution by default")
      .setDesc("Optional subtle corner credit on exported posters (off by default).")
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.includePosterCredit);
        tg.onChange((val) => {
          this.plugin.settings.includePosterCredit = val;
          void this.plugin.saveSettings();
        });
      });
  }
}
