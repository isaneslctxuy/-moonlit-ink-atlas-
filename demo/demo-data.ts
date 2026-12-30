import type { GraphData, GraphLink, GraphNode } from "../src/types";
import { computeGraphLayout } from "../src/layout-engine";

const CLUSTERS: Array<{ folder: string; titles: string[] }> = [
  {
    folder: "01-Celestial-Charts",
    titles: [
      "Suzhou Stone Star Map",
      "Twenty-Eight Mansions",
      "Three Enclosures",
      "Silver Moon Ephemeris",
      "Solstice Meridian Notes",
      "Equinox Alignment",
      "Polaris & Purple Forbidden",
      "Lunar Halo Optics",
      "Comet Records 1054",
      "Armillary Sphere Geometry",
      "Clepsydra Timekeeping",
      "Star Catalogue Index",
      "Ecliptic Coordinates",
      "Zenith Observation Log",
      "Night Sky Ink Palette"
    ]
  },
  {
    folder: "02-Ink-Aesthetics",
    titles: [
      "Xuan Paper Fiber Study",
      "Pine-Soot Ink Gradation",
      "Negative Space (Liubai)",
      "Song Dynasty Celadon Glaze",
      "Blue-Green Mineral Pigments",
      "Handscroll Viewing Rhythm",
      "Colophon & Seal Placement",
      "Brushstroke Pressure Map",
      "Mist & Mountain Silhouettes",
      "Calligraphy Line Weight",
      "Stone Rubbing Contrast",
      "Archival Paper Aging",
      "Silk Mounting Proportions",
      "Studio Lighting Notes",
      "Color Harmony Matrix"
    ]
  },
  {
    folder: "03-Architecture",
    titles: [
      "Suzhou Garden Borrowing Views",
      "Timber Bracket Systems",
      "Courtyard Rain Acoustics",
      "Lattice Window Geometry",
      "Moon Gate Framing",
      "Pavilion Sightlines",
      "Water Reflection Axis",
      "Scholar Rock Composition",
      "White Wall & Dark Tile",
      "Bridge Arch Curvature",
      "Covered Corridor Flow",
      "Bamboo Shadow Study",
      "Moss & Limestone Texture",
      "Teahouse Spatial Plan",
      "Garden Walk Sequence"
    ]
  },
  {
    folder: "04-Literature",
    titles: [
      "Tang Regulated Verse",
      "Song Ci Rhythm Patterns",
      "Travel Diaries of Xu Xiake",
      "Mountain-Water Poetry",
      "Autumn Moon Imagery",
      "Classical Preface Structure",
      "Marginalia & Commentary",
      "Translation Rhythm Notes",
      "Seasonal Motif Index",
      "Letter Writing Etiquette",
      "Anthology Cross-References",
      "Poetic Metaphor Graph",
      "Reading Log 2025",
      "Reading Log 2026",
      "Bookbinding Notes"
    ]
  },
  {
    folder: "05-Tea-and-Craft",
    titles: [
      "Biluochun Spring Harvest",
      "Water Temperature Curves",
      "Yixing Clay Porosity",
      "Celadon Cup Rim Profile",
      "Incense Blending Ratios",
      "Cedar & Agarwood Notes",
      "Woodblock Carving Tools",
      "Natural Indigo Dyeing",
      "Lacquer Curing Humidity",
      "Paper Knife Maintenance",
      "Ceramic Kiln Atmosphere",
      "Tea Tasting Journal",
      "Seasonal Brew Pairing",
      "Craft Workshop Directory",
      "Material Provenance"
    ]
  },
  {
    folder: "06-Knowledge-Systems",
    titles: [
      "Evergreen Note Principles",
      "Map of Content Design",
      "Bidirectional Link Hygiene",
      "Atomic Concept Naming",
      "Timeline Review Ritual",
      "Weekly Synthesis Workflow",
      "Graph Cluster Auditing",
      "Tag Taxonomy Rules",
      "Visualizing Long-Term Growth",
      "Offline-First Archive Plan",
      "Markdown Portability",
      "Poster Export Archive",
      "Annual Knowledge Retrospective",
      "Research Question Queue",
      "Digital Garden Index"
    ]
  }
];

export function buildDemoVault(): GraphData {
  const nodes: GraphNode[] = [];
  const folders = CLUSTERS.map((c) => c.folder);
  const startTs = Date.parse("2024-01-15T00:00:00Z");
  const endTs = Date.parse("2026-12-28T00:00:00Z");
  const total = CLUSTERS.reduce((acc, c) => acc + c.titles.length, 0);

  let idx = 0;
  for (let c = 0; c < CLUSTERS.length; c++) {
    const cluster = CLUSTERS[c];
    for (let j = 0; j < cluster.titles.length; j++) {
      const title = cluster.titles[j];
      const frac = idx / Math.max(1, total - 1);
      // Interleave creation dates across clusters for a realistic timeline replay
      const interleaved = ((j / cluster.titles.length) * 0.85 + (c / CLUSTERS.length) * 0.15) * 0.96 + frac * 0.04;
      const ts = Math.round(startTs + interleaved * (endTs - startTs));
      nodes.push({
        id: `${cluster.folder}/${title}.md`,
        title,
        folder: cluster.folder,
        tags: [`#${cluster.folder.slice(3).toLowerCase()}`],
        degree: 0,
        timestamp: ts,
        normTime: interleaved,
        x: 0,
        y: 0,
        z: 0,
        clusterIndex: c,
        isHub: false
      });
      idx++;
    }
  }

  const links: GraphLink[] = [];
  const seen = new Set<string>();
  const addLink = (a: number, b: number): void => {
    if (a === b || a < 0 || b < 0 || a >= nodes.length || b >= nodes.length) return;
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (seen.has(key)) return;
    seen.add(key);
    nodes[a].degree++;
    nodes[b].degree++;
    links.push({
      sourceIndex: a,
      targetIndex: b,
      sourceId: nodes[a].id,
      targetId: nodes[b].id,
      normTime: Math.max(nodes[a].normTime, nodes[b].normTime)
    });
  };

  // Intra-cluster hubs and chains
  let offset = 0;
  for (let c = 0; c < CLUSTERS.length; c++) {
    const len = CLUSTERS[c].titles.length;
    const hubA = offset;
    const hubB = offset + 1;
    for (let j = 1; j < len; j++) {
      addLink(offset + j, j % 2 === 0 ? hubA : hubB);
      if (j + 1 < len && j % 3 === 0) addLink(offset + j, offset + j + 1);
    }
    offset += len;
  }

  // Cross-cluster bridges
  for (let c = 0; c < CLUSTERS.length; c++) {
    const next = (c + 1) % CLUSTERS.length;
    addLink(c * 15, next * 15);
    addLink(c * 15 + 3, next * 15 + 7);
    addLink(c * 15 + 5, ((c + 2) % CLUSTERS.length) * 15 + 2);
  }

  const data: GraphData = {
    nodes,
    links,
    minTimestamp: startTs,
    maxTimestamp: endTs,
    folders
  };
  computeGraphLayout(data);
  return data;
}
