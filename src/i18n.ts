import type { UiLanguage } from "./types";

export interface UiStrings {
  viewTitle: string;
  searchPlaceholder: string;
  resetView: string;
  timeline: string;
  exportPoster: string;
  importPack: string;
  play: string;
  pause: string;
  openNote: string;
  close: string;
  notesUnit: string;
  linksUnit: string;
  connectedNotes: string;
  noConnections: string;
  folderLabel: string;
  dateLabel: string;
  webglFallbackTitle: string;
  webglFallbackDesc: string;
  posterModalTitle: string;
  posterRatio: string;
  posterTitleLabel: string;
  posterStatsLabel: string;
  posterCreditLabel: string;
  posterCreditDesc: string;
  posterMountingLabel: string;
  posterMountingTheme: string;
  posterMountingHandscroll: string;
  posterMountingCeladon: string;
  posterMountingStele: string;
  posterMountingClassic: string;
  posterFolderLabel: string;
  posterExportBtn: string;
  posterExporting: string;
  posterSaved: string;
  importSuccess: string;
  importFailed: string;
  noNotesFound: string;
  timelineAll: string;
}

const EN: UiStrings = {
  viewTitle: "Moonlit Ink Atlas",
  searchPlaceholder: "Find note...",
  resetView: "Reset",
  timeline: "Timeline",
  exportPoster: "4K Poster",
  importPack: "Import ZIP",
  play: "Play",
  pause: "Pause",
  openNote: "Open note",
  close: "Close",
  notesUnit: "notes",
  linksUnit: "links",
  connectedNotes: "Connected notes",
  noConnections: "No linked notes",
  folderLabel: "Folder",
  dateLabel: "Date",
  webglFallbackTitle: "WebGL 2 unavailable",
  webglFallbackDesc: "Searchable note list fallback. Enable hardware acceleration for 3D.",
  posterModalTitle: "Export 4K graph poster",
  posterRatio: "Aspect ratio",
  posterTitleLabel: "Title",
  posterStatsLabel: "Show vault stats",
  posterCreditLabel: "Include corner attribution",
  posterCreditDesc: "Corner credit and seal. Off by default.",
  posterMountingLabel: "Mounting style",
  posterMountingTheme: "Theme default",
  posterMountingHandscroll: "Handscroll brocade",
  posterMountingCeladon: "Song celadon crackle",
  posterMountingStele: "Ink-rubbing stele",
  posterMountingClassic: "Classic v1 frame",
  posterFolderLabel: "Output folder",
  posterExportBtn: "Export PNG",
  posterExporting: "Rendering 4K poster...",
  posterSaved: "Saved 4K poster to",
  importSuccess: "Imported themes",
  importFailed: "Theme pack import failed",
  noNotesFound: "No Markdown notes found.",
  timelineAll: "Full vault"
};

const ZH: UiStrings = {
  viewTitle: "月映山海 · 3D 图谱",
  searchPlaceholder: "寻星 / 搜索笔记...",
  resetView: "重置视角",
  timeline: "时间轴",
  exportPoster: "4K 海报",
  importPack: "导入主题包",
  play: "播放",
  pause: "暂停",
  openNote: "打开笔记",
  close: "关闭",
  notesUnit: "篇笔记",
  linksUnit: "条连线",
  connectedNotes: "关联笔记",
  noConnections: "暂无双向连线",
  folderLabel: "目录",
  dateLabel: "日期",
  webglFallbackTitle: "WebGL 2 不可用",
  webglFallbackDesc: "已降级为可搜索笔记列表。开启硬件加速后可使用 3D 视图。",
  posterModalTitle: "导出 4K 图谱海报",
  posterRatio: "画面比例",
  posterTitleLabel: "海报题名",
  posterStatsLabel: "显示知识库统计",
  posterCreditLabel: "显示角落出处落款",
  posterCreditDesc: "添加落款与印章，默认关闭。",
  posterMountingLabel: "装裱形制",
  posterMountingTheme: "跟随主题",
  posterMountingHandscroll: "手卷绫边",
  posterMountingCeladon: "宋瓷天青",
  posterMountingStele: "乌金碑拓",
  posterMountingClassic: "经典边框",
  posterFolderLabel: "库内保存目录",
  posterExportBtn: "导出 4K PNG",
  posterExporting: "正在渲染 4K 海报...",
  posterSaved: "已保存 4K 海报至",
  importSuccess: "已导入主题",
  importFailed: "主题包导入失败",
  noNotesFound: "当前库中未找到 Markdown 笔记。",
  timelineAll: "完整图谱"
};

export function resolveLang(pref: UiLanguage): "en" | "zh" {
  if (pref === "en" || pref === "zh") return pref;
  if (typeof navigator !== "undefined" && /^zh/i.test(navigator.language || "")) {
    return "zh";
  }
  return "en";
}

export function getStrings(lang: "en" | "zh"): UiStrings {
  return lang === "zh" ? ZH : EN;
}
