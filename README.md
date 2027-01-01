# Moonlit Ink Atlas

Moonlit Ink Atlas turns your Obsidian notes and their links into an offline WebGL 2 3D knowledge graph with ink-wash and moonlit aesthetics, timeline replay, and 4K poster export.

**Free & Open Source (MIT) + Optional Paid Theme & Poster Frame Pack ($12 one-time on Creem).** The plugin includes every core feature for free; the optional pack adds more visual themes and poster frames.

**Interactive web demo:** `https://isaneslctxuy.github.io/-moonlit-ink-atlas-/docs/` (uses a fictional sample vault)

![Moonlit Ink Atlas showing a 3D knowledge graph in Daylight Xuan Paper and Moonlit Ink Blue](https://raw.githubusercontent.com/isaneslctxuy/-moonlit-ink-atlas-/main/docs/images/readme-showcase-1200x675.png)

## Features

- **3D vault graph:** Explore your notes and the links between them in three dimensions. Labels appear for the most connected notes and for the note you hover over. Search for a note with **Find note...**, or select a note to preview it and open it with **Open note**. Desktop only; requires Obsidian 1.8.0 or later and WebGL 2. If WebGL 2 is unavailable, the plugin shows a fallback list instead.
- **Two built-in free themes:** **Daylight Xuan Paper** (日间宣纸素笺) is a light Song-painting ink-mountain theme on warm paper, and **Moonlit Ink Blue** (夜间银月墨青) is the default dark theme with a silver crescent moon and armillary star-chart. Turn off **Guofeng v2 atmosphere** in settings to keep the original v1 scene.
- **Timeline replay:** Watch your vault grow over time as the graph unfolds like a painted scroll. Each note uses its `date`, `created`, or `created_at` frontmatter date, falling back to the file's creation time.
- **4K export:** Save the current view as a PNG poster or wallpaper directly into your vault: 16:9 (3840×2160), 3:4 (2400×3200), or 1:1 (2880×2880). Built-in themes can use museum mounting styles (handscroll brocade, Song celadon crackle, ink-rubbing stele) or the classic v1 frame. Corner attribution and the theme seal are an **optional toggle** and are off by default; the plugin never adds a forced watermark.
- **Local theme import:** Import a `.zip` theme pack from Settings or from the graph view without unzipping it first.
- **Bilingual interface:** The graph view is available in English and Simplified Chinese. Choose **Auto**, **English**, or **简体中文** under **Settings → Moonlit Ink Atlas → Interface language**.

## Installation

### From Obsidian

1. Open **Settings → Community plugins**. Turn off restricted mode if it is enabled.
2. Select **Browse**, search for **Moonlit Ink Atlas**, then select **Install** and **Enable**.

### Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from [GitHub Releases](https://github.com/isaneslctxuy/-moonlit-ink-atlas-/releases).
2. Put the three files in `<your vault>/.obsidian/plugins/moonlit-ink-atlas/`. If your vault uses a different configuration folder, use that folder instead of `.obsidian`.
3. Reload Obsidian and enable **Moonlit Ink Atlas** under **Settings → Community plugins**.

## Quick start

1. Open the command palette and run **Moonlit Ink Atlas: Open 3D graph**, or select the **Open Moonlit Ink Atlas 3D graph** compass icon in the left ribbon.
2. Choose **Daylight Xuan Paper** or **Moonlit Ink Blue** from the theme dropdown in the graph view.
3. Select **Timeline**, then **Play** to replay how your vault grew. Use the slider to jump to a point in time.
4. Select **4K Poster**, or run **Moonlit Ink Atlas: Export 4K graph poster**. In the **Export 4K knowledge graph poster** dialog, choose an **Aspect ratio**, **Mounting style**, and **Poster title**, then select **Export 4K PNG**. The plugin saves the image to `Atlas Posters/` in your vault by default. Turn on **Include corner attribution** only if you want the Moonlit Ink Atlas credit and theme seal.

Check the exported image before sharing it publicly: labels in the poster may show note titles from your vault.

### Settings

Open **Settings → Moonlit Ink Atlas**:

- **Appearance:** **Interface language**, **Low-power rendering**, **Guofeng v2 atmosphere**, **Show hub note labels**, **Show backlink edges by default**, and **Excluded folders**.
- **Themes:** **Vault themes folder** (default `moonlit-ink-atlas-themes/`) and **Import theme pack (.zip)**. Imported v1 Pro themes keep their original scene and classic poster frame until you choose a mounting style in the poster dialog.
- **Poster export:** **Default poster folder** (default `Atlas Posters/`), **Apply v2 mounting to posters**, and **Include poster credit** (off by default; also controls the seal).

Ganzhi year labels on v2 posters use a simplified calendar: the stem-branch year follows the Gregorian year, and the season month is 冬月 for November–January, 春月 for February–April, 夏月 for May–July, and 秋月 for August–October. The traditional 立春 year boundary is not applied.

## Free Plugin vs Optional Pro Theme & Poster Frame Pack ($12)

| | Free plugin | Free plugin + optional Pro Theme & Poster Frame Pack |
|---|---|---|
| Price | Free | $12, one-time purchase on Creem |
| 3D vault graph, timeline replay, fallback list | Included | Included |
| 4K PNG poster and wallpaper export | Included | Included |
| Themes and poster frames | 2 built-in themes: **Daylight Xuan Paper** and **Moonlit Ink Blue** | Both built-in themes + 10 original Pro themes (5 light, 5 dark) with matching poster frames |
| Local ZIP theme import | Included | Included |
| Forced watermarks | None | None |
| License | MIT | Separate pack license in `LICENSE.txt` |

![Preview of the 10 optional Pro themes for Moonlit Ink Atlas](https://raw.githubusercontent.com/isaneslctxuy/-moonlit-ink-atlas-/main/docs/images/pro-themes-preview-grid.png)

**Get Moonlit Ink Atlas Pro Theme & Poster Pack on Creem:** `https://www.creem.io/product/prod_4FQa4o9WFltkkajAH1IoW`

### Included Pro themes

The pack includes 10 themes: 5 light and 5 dark.

1. **Blue-Green Landscape** (青绿山水) — light
2. **Song Celadon Glaze** (宋瓷天青) — light
3. **Stone Rubbing Stele** (金石碑拓) — dark
4. **Ancient Celestial Chart** (古籍星象) — dark
5. **Bamboo & Pine Mist** (竹影松风) — light
6. **Snow on Cold River** (寒江雪霁) — light
7. **Autumn Mountain Haze** (秋山暮霭) — dark
8. **TideMark Silver Moon** (潮痕银月) — dark
9. **White Jade & Cloud** (羊脂玉云) — light
10. **Indigo Silk Handscroll** (靛青绢本) — dark

### ZIP contents

`Moonlit-Ink-Atlas-Pro-Theme-Pack-v1.zip` contains 17 files: 10 theme JSON files, 4 procedural `overlay.png` textures (1600×900 transparent PNGs for Blue-Green Landscape, Song Celadon Glaze, Stone Rubbing Stele, and Snow on Cold River), `manifest.json`, `README.md`, and `LICENSE.txt`.

- `pro-qinglv-shanhe/theme.json`
- `pro-qinglv-shanhe/overlay.png`
- `pro-song-celadon/theme.json`
- `pro-song-celadon/overlay.png`
- `pro-stone-stele/theme.json`
- `pro-stone-stele/overlay.png`
- `pro-suzhou-celestial/theme.json`
- `pro-bamboo-mist/theme.json`
- `pro-winter-river/theme.json`
- `pro-winter-river/overlay.png`
- `pro-autumn-mist/theme.json`
- `pro-tidemark-silver/theme.json`
- `pro-jade-cloud/theme.json`
- `pro-indigo-scroll/theme.json`
- `manifest.json`
- `README.md`
- `LICENSE.txt`

### Importing a theme pack

1. Download `Moonlit-Ink-Atlas-Pro-Theme-Pack-v1.zip` from Creem.
2. Open **Settings → Moonlit Ink Atlas**, go to **Themes**, and select **Choose ZIP file** next to **Import theme pack (.zip)**. Choose the downloaded file. You do not need to unzip it.
   - Alternatively, select **Import ZIP** in the graph view, or run **Moonlit Ink Atlas: Import theme pack (.zip)** from the command palette.
3. The plugin stores each imported theme and its optional overlay texture in `moonlit-ink-atlas-themes/<theme-id>/` inside your vault. To use a different location, change **Vault themes folder** before importing. The importer does not copy the pack's documentation or license; unzip the original download to read them.
4. Select the imported theme from the theme dropdown in the graph view (importing from Settings automatically refreshes open graph views; if you copied files manually, reopen the graph view).

**Manual import:** Unzip the download and copy the theme JSON files into the folder set under **Vault themes folder**. Texture paths in the theme files are resolved relative to that folder, or to its `textures/` subfolder.

## Disclosures and privacy

- **Payments:** The plugin is free and open source under the MIT License. The optional Pro Theme & Poster Frame Pack is sold separately through Creem for $12 as a one-time purchase. The plugin never adds forced watermarks and shows no purchase popups or repeated purchase reminders.
- **Network use:** The plugin makes zero network requests. Purchase links in this README open externally in your browser only when you click them.
- **Telemetry:** None.
- **Account:** No account or license key is required to use the plugin or import themes.
- **File access:** The plugin reads and writes files only inside your Obsidian vault. It reads notes and their links and saves exported posters and imported themes there. When you import a ZIP, you select the file with a system file picker, and the plugin copies its themes into the vault.
- **Desktop only:** This plugin is for Obsidian desktop 1.8.0 or later (`isDesktopOnly: true`) and requires WebGL 2 for the 3D view.

## Support

Report plugin bugs or request features on [GitHub Issues](https://github.com/isaneslctxuy/-moonlit-ink-atlas-/issues). Include your Obsidian version, operating system, and graphics hardware if the issue involves rendering. Remove private content from any screenshots or sample notes you attach.

For Pro pack orders, downloads, or refund questions, contact support@crismon.studio.

## License

The plugin is released under the [MIT License](https://github.com/isaneslctxuy/-moonlit-ink-atlas-/blob/main/LICENSE). The optional Pro Theme & Poster Frame Pack is distributed under the separate license included with the pack.

This community plugin is not affiliated with or endorsed by Obsidian.

## More from our studio

- [PPTX Exporter](https://community.obsidian.md/plugins/pptx-exporter), an Obsidian plugin that turns Markdown notes into editable PowerPoint presentations.
- [InkHue](https://isaneslctxuy.github.io/inkhue/), a free daily puzzle about traditional Chinese colors.
- [SelfHost Automation Atlas](https://isaneslctxuy.github.io/selfhost-atlas/), a free index of self-hosted automation projects and n8n workflow scenarios.
- [Ink & Wash NPR](https://github.com/isaneslctxuy/ink-and-wash-npr), a free, open-source (GPL-3.0) Blender add-on for procedural Eastern ink-wash shaders.
