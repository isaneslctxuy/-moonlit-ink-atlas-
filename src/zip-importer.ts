import { TFile } from "obsidian";
import type { App } from "obsidian";
import { cleanVaultPath, inspectThemePackZip } from "./zip-inspect";

export { inspectThemePackZip } from "./zip-inspect";
export type { ZipImportPlan } from "./zip-inspect";

async function ensureFolder(app: App, folderPath: string): Promise<void> {
  const parts = cleanVaultPath(folderPath).split("/").filter(Boolean);
  let cur = "";
  for (const part of parts) {
    cur = cur ? `${cur}/${part}` : part;
    if (!app.vault.getAbstractFileByPath(cur)) {
      await app.vault.createFolder(cur);
    }
  }
}

export async function importThemePackToVault(
  app: App,
  themesFolder: string,
  zipBytes: Uint8Array
): Promise<{ importedIds: string[]; textureCount: number; skippedCount: number; rejectedCount: number }> {
  const plan = inspectThemePackZip(zipBytes);
  if (plan.themes.length === 0) {
    const detail = plan.rejected[0]?.reason ?? "No valid theme JSON files found in ZIP.";
    throw new Error(detail);
  }

  const root = cleanVaultPath(themesFolder);
  await ensureFolder(app, root);

  for (const t of plan.themes) {
    const fullPath = cleanVaultPath(`${root}/${t.relPath}`);
    const parent = fullPath.slice(0, fullPath.lastIndexOf("/"));
    await ensureFolder(app, parent);
    const existing = app.vault.getAbstractFileByPath(fullPath);
    if (existing instanceof TFile) {
      await app.vault.modify(existing, t.content);
    } else if (!existing) {
      await app.vault.create(fullPath, t.content);
    }
  }

  for (const tex of plan.textures) {
    const fullPath = cleanVaultPath(`${root}/${tex.relPath}`);
    const parent = fullPath.slice(0, fullPath.lastIndexOf("/"));
    await ensureFolder(app, parent);
    const existing = app.vault.getAbstractFileByPath(fullPath);
    const arrayBuf = tex.bytes.buffer.slice(tex.bytes.byteOffset, tex.bytes.byteOffset + tex.bytes.byteLength) as ArrayBuffer;
    if (existing instanceof TFile) {
      await app.vault.modifyBinary(existing, arrayBuf);
    } else if (!existing) {
      await app.vault.createBinary(fullPath, arrayBuf);
    }
  }

  return {
    importedIds: plan.themes.map((t) => t.id),
    textureCount: plan.textures.length,
    skippedCount: plan.skipped.length,
    rejectedCount: plan.rejected.length
  };
}
