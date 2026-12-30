import { Notice, Plugin, WorkspaceLeaf } from "obsidian";
import type { AtlasSettings, AtlasTheme } from "./types";
import { DEFAULT_SETTINGS } from "./types";
import { loadAllThemes } from "./theme-loader";
import { MoonlitAtlasView, VIEW_TYPE_MOONLIT_ATLAS } from "./atlas-view";
import { MoonlitAtlasSettingTab } from "./settings";
import { resolveLang } from "./i18n";

export default class MoonlitInkAtlasPlugin extends Plugin {
  settings: AtlasSettings = { ...DEFAULT_SETTINGS };

  async onload(): Promise<void> {
    await this.loadSettings();

    this.registerView(VIEW_TYPE_MOONLIT_ATLAS, (leaf: WorkspaceLeaf) => new MoonlitAtlasView(leaf, this));

    this.addRibbonIcon("compass", "Open Moonlit Ink Atlas 3D graph", () => {
      void this.activateView();
    });

    this.addCommand({
      id: "open-3d-graph",
      name: "Open 3D graph",
      callback: () => {
        void this.activateView();
      }
    });

    this.addCommand({
      id: "export-4k-poster",
      name: "Export 4K graph poster",
      callback: () => {
        const view = this.getOpenAtlasView();
        if (view) {
          view.openPosterModal();
        } else {
          new Notice("Open the Moonlit Ink Atlas 3D graph view first.");
        }
      }
    });

    this.addCommand({
      id: "import-theme-pack",
      name: "Import theme pack (.zip)",
      callback: () => {
        const view = this.getOpenAtlasView();
        if (view) {
          view.triggerZipImport(resolveLang(this.settings.language));
        } else {
          void this.activateView().then(() => {
            this.getOpenAtlasView()?.triggerZipImport(resolveLang(this.settings.language));
          });
        }
      }
    });

    this.addSettingTab(new MoonlitAtlasSettingTab(this.app, this));
  }

  onunload(): void {
    // Obsidian detaches registered views automatically, triggering MoonlitAtlasView.onClose()
    // which disposes the WebGLRenderer, geometries, materials, textures, and animation loop.
  }

  private getOpenAtlasView(): MoonlitAtlasView | null {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_MOONLIT_ATLAS);
    if (leaves.length === 0) return null;
    const v = leaves[0].view;
    return v instanceof MoonlitAtlasView ? v : null;
  }

  async activateView(): Promise<void> {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_MOONLIT_ATLAS)[0];
    if (!leaf) {
      leaf = workspace.getLeaf(true);
      await leaf.setViewState({ type: VIEW_TYPE_MOONLIT_ATLAS, active: true });
    }
    await workspace.revealLeaf(leaf);
  }

  async refreshOpenViews(): Promise<void> {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_MOONLIT_ATLAS);
    for (const leaf of leaves) {
      if (leaf.view instanceof MoonlitAtlasView) {
        await leaf.view.refreshThemes();
      }
    }
  }

  async getThemes(): Promise<AtlasTheme[]> {
    return loadAllThemes(this.app, this.settings.themesFolder);
  }

  async loadSettings(): Promise<void> {
    const loaded = (await this.loadData()) as Partial<AtlasSettings> | null;
    this.settings = { ...DEFAULT_SETTINGS, ...(loaded ?? {}) };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
