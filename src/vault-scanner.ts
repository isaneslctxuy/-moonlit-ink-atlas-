import type { App, TFile } from "obsidian";
import type { GraphData, GraphLink, GraphNode } from "./types";
import { computeGraphLayout } from "./layout-engine";

function isExcludedPath(path: string, configDir: string, excludedFolders: string[]): boolean {
  const segs = path.split("/");
  for (const seg of segs) {
    if (seg.startsWith(".")) return true;
    if (seg === configDir) return true;
  }
  const lower = path.toLowerCase();
  for (const ex of excludedFolders) {
    const clean = ex.trim().replace(/^\/+|\/+$/g, "").toLowerCase();
    if (!clean) continue;
    if (lower === clean || lower.startsWith(`${clean}/`)) return true;
  }
  return false;
}

function parseDateValue(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return null;
}

export function scanVaultGraph(app: App, excludedFolders: string[]): GraphData {
  const configDir = app.vault.configDir || ".obsidian";
  const files = app.vault
    .getMarkdownFiles()
    .filter((f) => !isExcludedPath(f.path, configDir, excludedFolders));

  const indexByPath = new Map<string, number>();
  const folderSet = new Set<string>();
  const rawNodes: GraphNode[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const cache = app.metadataCache.getFileCache(file);
    const fm = cache?.frontmatter as Record<string, unknown> | undefined;

    const topFolder = file.path.includes("/") ? file.path.split("/")[0] : "(root)";
    folderSet.add(topFolder);

    const tags: string[] = [];
    if (cache?.tags) {
      for (const t of cache.tags) tags.push(t.tag);
    }
    if (fm && Array.isArray(fm.tags)) {
      for (const t of fm.tags) {
        if (typeof t === "string") tags.push(t.startsWith("#") ? t : `#${t}`);
      }
    }

    const title =
      fm && typeof fm.title === "string" && fm.title.trim().length > 0
        ? fm.title.trim()
        : file.basename;

    const fmDate =
      (fm && (parseDateValue(fm.date) ?? parseDateValue(fm.created) ?? parseDateValue(fm.created_at))) || null;
    const timestamp = fmDate ?? file.stat.ctime ?? file.stat.mtime ?? Date.now();

    indexByPath.set(file.path, i);
    rawNodes.push({
      id: file.path,
      title,
      folder: topFolder,
      tags,
      degree: 0,
      timestamp,
      normTime: 0,
      x: 0,
      y: 0,
      z: 0,
      clusterIndex: 0,
      isHub: false
    });
  }

  const folders = Array.from(folderSet).sort();
  const folderIdx = new Map<string, number>();
  folders.forEach((f, idx) => folderIdx.set(f, idx));

  const resolvedLinks = app.metadataCache.resolvedLinks;
  const links: GraphLink[] = [];
  const edgeSeen = new Set<string>();

  for (const [sourcePath, targets] of Object.entries(resolvedLinks)) {
    const sIdx = indexByPath.get(sourcePath);
    if (sIdx === undefined) continue;
    for (const targetPath of Object.keys(targets)) {
      const tIdx = indexByPath.get(targetPath);
      if (tIdx === undefined || tIdx === sIdx) continue;
      const key = sIdx < tIdx ? `${sIdx}:${tIdx}` : `${tIdx}:${sIdx}`;
      if (edgeSeen.has(key)) continue;
      edgeSeen.add(key);
      rawNodes[sIdx].degree += 1;
      rawNodes[tIdx].degree += 1;
      links.push({
        sourceIndex: sIdx,
        targetIndex: tIdx,
        sourceId: sourcePath,
        targetId: targetPath,
        normTime: 0
      });
    }
  }

  let minTs = Infinity;
  let maxTs = -Infinity;
  for (const n of rawNodes) {
    n.clusterIndex = folderIdx.get(n.folder) ?? 0;
    if (n.timestamp < minTs) minTs = n.timestamp;
    if (n.timestamp > maxTs) maxTs = n.timestamp;
  }
  if (!Number.isFinite(minTs)) {
    minTs = Date.now();
    maxTs = minTs;
  }
  const span = Math.max(1, maxTs - minTs);
  for (const n of rawNodes) {
    n.normTime = (n.timestamp - minTs) / span;
  }
  for (const l of links) {
    l.normTime = Math.max(rawNodes[l.sourceIndex].normTime, rawNodes[l.targetIndex].normTime);
  }

  const data: GraphData = {
    nodes: rawNodes,
    links,
    minTimestamp: minTs,
    maxTimestamp: maxTs,
    folders
  };
  computeGraphLayout(data);
  return data;
}

export async function readNoteExcerpt(app: App, path: string, maxChars = 260): Promise<string> {
  const file = app.vault.getAbstractFileByPath(path);
  if (!file || !("extension" in file)) return "";
  const content = await app.vault.cachedRead(file as TFile);
  const stripped = content
    .replace(/^---[\s\S]*?---\s*/, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/[#>*_`~-]{1,}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return stripped.length > maxChars ? `${stripped.slice(0, maxChars)}…` : stripped;
}
