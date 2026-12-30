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
      .setDesc("English, Simplified Chinese, or match Obsidian automatically.")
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
      .setDesc("Lower pixel ratio, particles, and idle rotation.")
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.lowPowerMode);
        tg.onChange((val) => {
          this.plugin.settings.lowPowerMode = val;
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Show hub note labels")
      .setDesc("Show titles on the highest-degree hub notes.")
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.showHubLabels);
        tg.onChange((val) => {
          this.plugin.settings.showHubLabels = val;
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Guofeng v2 atmosphere")
      .setDesc("Armillary, mountains, curved links. Off keeps v1.")
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.guofengV2Atmosphere);
        tg.onChange((val) => {
          this.plugin.settings.guofengV2Atmosphere = val;
          void this.plugin.saveSettings();
          void this.plugin.refreshOpenViews();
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
      .setDesc("Comma-separated folders omitted from the 3D graph.")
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
      .setDesc("Vault folder for imported theme packs.")
      .addText((t) => {
        t.setValue(this.plugin.settings.themesFolder);
        t.onChange((val) => {
          this.plugin.settings.themesFolder = val.trim() || "moonlit-ink-atlas-themes";
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Import theme pack (.zip)")
      .setDesc("Import an offline theme pack ZIP into the vault.")
      .addButton((btn) => {
        btn.setButtonText("Choose ZIP file").onClick(() => {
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
      .setDesc("Vault folder for exported 4K PNG posters.")
      .addText((t) => {
        t.setValue(this.plugin.settings.posterOutputFolder);
        t.onChange((val) => {
          this.plugin.settings.posterOutputFolder = val.trim() || "Atlas Posters";
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Apply v2 mounting to posters")
      .setDesc("Museum mounting for built-ins. Imported themes keep classic frames.")
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.applyV2Mounting);
        tg.onChange((val) => {
          this.plugin.settings.applyV2Mounting = val;
          void this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Include poster credit")
      .setDesc("Corner credit and theme seal. Off by default.")
      .addToggle((tg) => {
        tg.setValue(this.plugin.settings.includePosterCredit);
        tg.onChange((val) => {
          this.plugin.settings.includePosterCredit = val;
          void this.plugin.saveSettings();
        });
      });
  }
}
